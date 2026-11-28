const { z } = require('zod');
const { objectId } = require('./common');

exports.generateTasks = z.object({
  projectId: objectId.optional(),
  prompt: z.string().trim().min(5, 'Describe the project or feature you want to break into tasks').max(2000),
});

exports.taskDescription = z.object({
  title: z.string().trim().min(2, 'Enter a task title first').max(200),
  projectId: objectId.optional(),
});

exports.projectParam = z.object({ projectId: objectId });
