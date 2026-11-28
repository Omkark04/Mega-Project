import { useContext, useEffect } from 'react'
import { SocketContext } from '@/context/SocketContext'

export const useSocket = () => useContext(SocketContext)

// Subscribe to a socket event for the lifetime of the component
export function useSocketEvent(event, handler) {
  const { socket } = useSocket()
  useEffect(() => {
    if (!socket) return undefined
    socket.on(event, handler)
    return () => socket.off(event, handler)
  }, [socket, event, handler])
}
