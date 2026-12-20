import { createContext, useContext } from 'react'

interface Value { refresh: () => void; refreshing: boolean; refreshCase: (caseId: number, misc: boolean) => Promise<void> }
export const RefreshContext = createContext<Value | null>(null)
export const useRefresh = () => useContext(RefreshContext)
