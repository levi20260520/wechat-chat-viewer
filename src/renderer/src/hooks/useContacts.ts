import { useState, useEffect } from 'react'
import type { ContactDTO, SessionDTO } from '../../../shared/types/contact'

export function useContacts() {
  const [sessions, setSessions] = useState<SessionDTO[]>([])
  const [contacts, setContacts] = useState<ContactDTO[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const load = async (): Promise<void> => {
      setLoading(true)
      try {
        const [s, c] = await Promise.all([
          window.wechatAPI.getSessions(),
          window.wechatAPI.getContacts()
        ])
        setSessions(s)
        setContacts(c)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  return { sessions, contacts, loading }
}
