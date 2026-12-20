import { createContext, useContext } from 'react'

// Lets any panel (the day's case list, a case's hearing history) reload the hearings, like the refresh button on the web app
interface Value { refresh: () => void; refreshing: boolean }
export const RefreshContext = createContext<Value | null>(null)
export const useRefresh = () => useContext(RefreshContext)
