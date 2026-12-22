import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
// Thema Craftery: lettertypes en vormen, alleen bij `html[data-thema="craftery"]`.
import './craftery.css'
import App from './App'
import AppFout from './components/ui/AppFout'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <AppFout><App /></AppFout>
)
