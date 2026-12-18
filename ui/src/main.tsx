import { ReactFlowProvider } from '@xyflow/react';
import { MotionConfig } from 'motion/react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { TooltipProvider } from './components/ui/tooltip';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <TooltipProvider delayDuration={300}>
      <ReactFlowProvider>
        <App />
      </ReactFlowProvider>
    </TooltipProvider>
  </MotionConfig>,
);
