import { Navigate } from "react-router-dom";

const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem("token");
//   console.log("Checking ProtectedRoute: token =", token); // Debug
  return token ? children : <Navigate to="/" replace />;
};

export default ProtectedRoute;
