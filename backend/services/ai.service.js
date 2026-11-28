const { z } = require('zod');
const { ai, model } = require('../config/gemini');
const Task = require('../models/Task');
const AiUsageLog = require('../models/AiUsageLog');
const { loadProjectForView, loadProjectForManage } = require('../utils/projectAccess');

const generatedTaskListSchema = z.object({
  tasks: z.array(
    z.object({
      title: z.string().min(2).max(200),
      description: z.string().max(2000).optional().default(''),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
      estimateHours: z.coerce.number().min(1).max(200).default(4),
      labels: z.array(z.string()).max(5).optional().default([]),
    }),
  ).min(1).max(20),
});

const generatedDescriptionSchema = z.object({
  description: z.string(),
  requirements: z.array(z.string()).default([]),
  acceptanceCriteria: z.array(z.string()).default([]),
  estimatedComplexity: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  estimateHours: z.coerce.number().min(1).max(200).default(4),
});

const generatedSummarySchema = z.object({
  potentialRisks: z.array(z.string()).default([]),
  recommendations: z.array(z.string()).default([]),
  executiveSummary: z.string().default(''),
});

// Intelligent rule-based fallbacks when GEMINI_API_KEY is not configured in local dev
function fallbackTasksFromPrompt(prompt) {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();
  const isEcom = /e-?commerce|shop|store|payment|cart|checkout/.test(lower);
  const isAuth = /auth|login|oauth|jwt|register/.test(lower);

  const items = [
    {
      title: 'Initialize Project Architecture & Configuration',
      description: `Set up repository structure, environment configuration, and CI checks for: ${clean.slice(0, 120)}.`,
      priority: 'high',
      estimateHours: 4,
      labels: ['setup', 'architecture'],
    },
    {
      title: 'Design Database Schema & Indexes',
      description: 'Define Mongoose models, validation rules, and compound tenant indexes.',
      priority: 'high',
      estimateHours: 6,
      labels: ['database', 'backend'],
    },
  ];

  if (isAuth) {
    items.push({
      title: 'Develop Authentication & RBAC Middleware',
      description: 'Implement registration, login, JWT access/refresh token rotation, and role guards.',
      priority: 'high',
      estimateHours: 8,
      labels: ['auth', 'security'],
    });
  }

  items.push(
    {
      title: isEcom ? 'Build Product Catalog & Search APIs' : 'Develop Core REST API Endpoints',
      description: 'Create validated CRUD controllers, tenant-scoped services, and pagination.',
      priority: 'high',
      estimateHours: 10,
      labels: ['backend', 'api'],
    },
    {
      title: 'Build Responsive Frontend Views & Forms',
      description: 'Develop React pages, form validation with Zod, and loading/empty states.',
      priority: 'medium',
      estimateHours: 12,
      labels: ['frontend', 'ui'],
    },
  );

  if (isEcom) {
    items.push({
      title: 'Integrate Payment Gateway & Webhook Handler',
      description: 'Connect checkout session flow and idempotent payment confirmation webhooks.',
      priority: 'urgent',
      estimateHours: 8,
      labels: ['payments', 'backend'],
    });
  }

  items.push(
    {
      title: 'Write Automated Integration & E2E Tests',
      description: 'Verify RBAC permissions, validation edge cases, and primary user journeys.',
      priority: 'medium',
      estimateHours: 6,
      labels: ['testing', 'qa'],
    },
    {
      title: 'Configure Production Deployment & Monitoring',
      description: 'Set up environment variables, CORS, health checks, and deployment pipeline.',
      priority: 'low',
      estimateHours: 4,
      labels: ['devops'],
    },
  );
  return { tasks: items, source: 'smart_template' };
}

function fallbackTaskDescription(title) {
  return {
    description: `Design, implement, and verify "${title}" following WorkSync coding, accessibility, and security standards.`,
    requirements: [
      `Implement core functionality for ${title} with clean separation between UI and API service layer`,
      'Validate all user inputs using Zod schemas and display clear field-level feedback',
      'Ensure responsive layout across desktop and mobile viewports with light and dark theme support',
    ],
    acceptanceCriteria: [
      'All happy-path and error-state interactions work without console or network errors',
      'Role-based access control and tenant isolation are enforced on every API call',
      'Unit or integration tests pass for the new behavior',
    ],
    estimatedComplexity: 'Medium',
    estimateHours: 6,
    source: 'smart_template',
  };
}

function fallbackProjectSummary({ project, counts, overdueTasks, highPriorityPending }) {
  const risks = [];
  const recommendations = [];

  if (overdueTasks.length > 0) {
    risks.push(`${overdueTasks.length} task(s) are past their deadline (including "${overdueTasks[0].title}").`);
    recommendations.push(`Reallocate capacity or pair an additional developer on "${overdueTasks[0].title}" to unblock delivery.`);
  }
  if (highPriorityPending.length > 0) {
    risks.push(`${highPriorityPending.length} high/urgent-priority task(s) are still pending completion.`);
    recommendations.push('Prioritize high/urgent items in the next daily standup before starting low-priority work.');
  }
  if (risks.length === 0) {
    risks.push('No overdue bottlenecks detected; schedule velocity is currently on track.');
    recommendations.push('Continue moving In-Review items through QA to maintain steady completion momentum.');
  }

  return {
    executiveSummary: `${project.name} is ${counts.progress}% complete (${counts.completed} of ${counts.total} tasks finished, ${counts.pending} pending, ${counts.overdue} overdue).`,
    potentialRisks: risks,
    recommendations,
    source: 'smart_template',
  };
}

async function callGeminiJson(prompt, schema) {
  if (!ai) return null;
  const started = Date.now();
  const res = await ai.models.generateContent({
    model,
    contents: prompt,
    config: { responseMimeType: 'application/json' },
  });
  const parsed = JSON.parse(res.text);
  return {
    data: schema.parse(parsed),
    latencyMs: Date.now() - started,
    inputTokens: res.usageMetadata?.promptTokenCount || 0,
    outputTokens: res.usageMetadata?.candidatesTokenCount || 0,
  };
}

async function recordUsage(req, feature, meta = {}, status = 'success') {
  if (!req.companyId) return;
  await AiUsageLog.create({
    companyId: req.companyId,
    userId: req.user._id,
    feature,
    model: ai ? model : 'smart_template',
    inputTokens: meta.inputTokens || 0,
    outputTokens: meta.outputTokens || 0,
    latencyMs: meta.latencyMs || 0,
    status,
  }).catch(() => null);
}

// 1. AI Task Generator
exports.generateTasks = async (req, { projectId, prompt }) => {
  if (projectId) await loadProjectForManage(req, projectId);
  try {
    const gem = await callGeminiJson(
      `You are a senior software project manager. Break down the following project goal into 6 to 8 actionable engineering tasks.
Return JSON matching: { "tasks": [{ "title": string, "description": string, "priority": "low"|"medium"|"high"|"urgent", "estimateHours": number, "labels": string[] }] }.
Project Goal: """${prompt.slice(0, 2000)}"""`,
      generatedTaskListSchema,
    );
    if (gem) {
      await recordUsage(req, 'task_generator', gem, 'success');
      return { tasks: gem.data.tasks, source: 'gemini' };
    }
  } catch {
    await recordUsage(req, 'task_generator', {}, 'error');
  }
  const fb = fallbackTasksFromPrompt(prompt);
  await recordUsage(req, 'task_generator', { latencyMs: 5 }, 'success');
  return fb;
};

// 2. AI Task Description Generator
exports.taskDescription = async (req, { title, projectId }) => {
  if (projectId) await loadProjectForView(req, projectId);
  try {
    const gem = await callGeminiJson(
      `You are a technical lead writing a clear engineering specification for a task titled "${title.slice(0, 200)}".
Return JSON matching: { "description": string, "requirements": string[], "acceptanceCriteria": string[], "estimatedComplexity": "Low"|"Medium"|"High", "estimateHours": number }.`,
      generatedDescriptionSchema,
    );
    if (gem) {
      await recordUsage(req, 'task_description', gem, 'success');
      return { ...gem.data, source: 'gemini' };
    }
  } catch {
    await recordUsage(req, 'task_description', {}, 'error');
  }
  const fb = fallbackTaskDescription(title);
  await recordUsage(req, 'task_description', { latencyMs: 5 }, 'success');
  return fb;
};

// 3. AI Project Summary
exports.projectSummary = async (req, projectId) => {
  const { project } = await loadProjectForView(req, projectId);
  const now = new Date();
  const tasks = await Task.find({ companyId: req.companyId, projectId: project._id, deletedAt: null })
    .select('title status priority dueDate')
    .lean();

  const completed = tasks.filter((t) => t.status === 'completed');
  const pending = tasks.filter((t) => t.status !== 'completed');
  const overdueTasks = pending.filter((t) => t.dueDate && new Date(t.dueDate) < now);
  const highPriorityPending = pending.filter((t) => ['high', 'urgent'].includes(t.priority));
  const progress = tasks.length > 0 ? Math.round((completed.length / tasks.length) * 100) : 0;

  const counts = {
    total: tasks.length,
    completed: completed.length,
    pending: pending.length,
    overdue: overdueTasks.length,
    progress,
  };

  let narrative = null;
  try {
    const gem = await callGeminiJson(
      `Analyze this software project and return JSON matching: { "executiveSummary": string, "potentialRisks": string[], "recommendations": string[] }.
Project: "${project.name}" (Status: ${project.status}, Progress: ${progress}%, Completed: ${counts.completed}, Pending: ${counts.pending}, Overdue: ${counts.overdue}).
Overdue task titles: ${JSON.stringify(overdueTasks.map((t) => t.title).slice(0, 8))}
Pending high-priority titles: ${JSON.stringify(highPriorityPending.map((t) => t.title).slice(0, 8))}`,
      generatedSummarySchema,
    );
    if (gem) {
      await recordUsage(req, 'project_summary', gem, 'success');
      narrative = { ...gem.data, source: 'gemini' };
    }
  } catch {
    await recordUsage(req, 'project_summary', {}, 'error');
  }

  if (!narrative) {
    narrative = fallbackProjectSummary({ project, counts, overdueTasks, highPriorityPending });
    await recordUsage(req, 'project_summary', { latencyMs: 5 }, 'success');
  }

  return {
    project: { _id: project._id, name: project.name, key: project.key, status: project.status, deadline: project.deadline },
    overallProgress: progress,
    completedTasks: counts.completed,
    pendingTasks: counts.pending,
    overdueTasks: counts.overdue,
    totalTasks: counts.total,
    ...narrative,
  };
};
