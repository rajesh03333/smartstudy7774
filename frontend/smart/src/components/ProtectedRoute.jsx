import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

const ProtectedRoute = ({ children }) => {
  const [isValid, setIsValid] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("token");

    const validateToken = async () => {
      try {
        const res = await fetch("http://localhost:5000/api/validate-token", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (res.ok) setIsValid(true);
        else throw new Error("Invalid token");
      } catch {
        setIsValid(false);
      }
    };

    if (token) validateToken();
    else setIsValid(false);
  }, []);

  if (isValid === null) return <div>Loading...</div>;
  if (!isValid) return <Navigate to="/" replace />;
  return children;
};

export default ProtectedRoute;
