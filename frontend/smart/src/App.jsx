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

function App() {
  return (
    <Routes>
      <Route path="/" element={<AuthForm />} />
      <Route
        path="/PlanModeSelection"
        element={
          <ProtectedRoute>
            <PlanModeSelection />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/:scheduleId?"
        element={
          <ProtectedRoute>
            <Dashboard/>
          </ProtectedRoute>
        }
      />
      <Route
        path="/schedules"
        element={
          <ProtectedRoute>
            <Schedules />
          </ProtectedRoute>
        }
      />
      <Route
        path="/ai-plan"
        element={
          <ProtectedRoute>
            <AIPlan />
          </ProtectedRoute>
        }
      />
      <Route 
      path="/custom-plan"
      element={
        <ProtectedRoute>
          <CustomPlan/>
        </ProtectedRoute>
      }
      />
      <Route
      path="/documents"
      element={
        <ProtectedRoute>
          <Documents />
        </ProtectedRoute>
      }
      />
    </Routes>
  );
}

export default App;
