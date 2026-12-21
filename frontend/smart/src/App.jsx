import "./App.css";
import AuthForm from "./components/AuthForm";
import PlanModeSelection from "./components/PlanModeSelection";
import Dashboard from "./components/Dashboard";
import AIPlan from "./components/AIPlan";
import ProtectedRoute from "./components/ProtectedRoute";
import { Route, Routes } from "react-router-dom";
import CustomPlan from "./components/CustomPlan";
import Schedules from "./components/Schedules";
import Documents from "./components/Documents";
import AppShell from "./components/AppShell";

const ProtectedPage = ({ children }) => (
  <ProtectedRoute>
    <AppShell>{children}</AppShell>
  </ProtectedRoute>
);

function App() {
  return (
    <Routes>
      <Route path="/" element={<AuthForm />} />
      <Route
        path="/PlanModeSelection"
        element={
          <ProtectedPage>
            <PlanModeSelection />
          </ProtectedPage>
        }
      />
      <Route
        path="/dashboard/:scheduleId?"
        element={
          <ProtectedPage>
            <Dashboard/>
          </ProtectedPage>
        }
      />
      <Route
        path="/schedules"
        element={
          <ProtectedPage>
            <Schedules />
          </ProtectedPage>
        }
      />
      <Route
        path="/ai-plan"
        element={
          <ProtectedPage>
            <AIPlan />
          </ProtectedPage>
        }
      />
      <Route 
      path="/custom-plan"
      element={
        <ProtectedPage>
          <CustomPlan/>
        </ProtectedPage>
      }
      />
      <Route
      path="/documents"
      element={
        <ProtectedPage>
          <Documents />
        </ProtectedPage>
      }
      />
    </Routes>
  );
}

export default App;
