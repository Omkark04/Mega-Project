import { createContext, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '@/hooks/useAuth'
import { getAccessToken } from '@/services/api'

export const SocketContext = createContext({ socket: null, onlineUserIds: new Set() })

export function SocketProvider({ children }) {
  const { user } = useAuth()
  const [socket, setSocket] = useState(null)
  const [onlineUserIds, setOnline] = useState(new Set())

  useEffect(() => {
    if (!user) return undefined
    const s = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
      auth: (cb) => cb({ token: getAccessToken() }),
      transports: ['websocket'],
    })
    s.on('presence:snapshot', ({ onlineUserIds: ids }) => setOnline(new Set(ids)))
    s.on('presence:update', ({ userId, status }) =>
      setOnline((prev) => {
        const next = new Set(prev)
        if (status === 'online') next.add(userId)
        else next.delete(userId)
        return next
      }))
    setSocket(s)
    return () => { s.disconnect(); setSocket(null) }
  }, [user?._id || user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  return <SocketContext.Provider value={{ socket, onlineUserIds }}>{children}</SocketContext.Provider>
}
