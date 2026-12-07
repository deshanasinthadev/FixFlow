import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { DbProvider } from './db/store'
import ConnectedWorkspace from './app/ConnectedWorkspace'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {import.meta.env.VITE_FIXFLOW_API ? <ConnectedWorkspace base={import.meta.env.VITE_FIXFLOW_API} /> : <DbProvider>
      <App />
    </DbProvider>}
  </React.StrictMode>,
)
