import { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { FiBookOpen, FiCheckCircle, FiClock } from "react-icons/fi";

const AuthForm = () => {
  const [isSignup, setIsSignup] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [responseMessage, setResponseMessage] = useState(null);
  const [isError, setIsError] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const url = isSignup
      ? "http://localhost:5000/auth/signup"
      : "http://localhost:5000/auth/login";

    const body = isSignup
      ? {
          name: formData.name,
          email: formData.email,
          password: formData.password,
        }
      : { email: formData.email, password: formData.password };

    try {
      const response = await axios.post(url, body, {
        headers: {
          "Content-Type": "application/json",
        },
      });
      const token = response.data.token;
      const user = response.data.user;
      if (token && user) {
        localStorage.setItem("token", token);
        localStorage.setItem("userId", user._id);
        localStorage.setItem("userName", user.name);
      }
      setIsError(false);
      setResponseMessage(response.data.msg || "Success! You're logged in.");
      setTimeout(() => {
        if (isSignup) {
          if (!localStorage.getItem("userName")) {
            localStorage.setItem("userName", formData.name);
          }
          navigate("/PlanModeSelection");
        } else {
          navigate("/DashBoard", { state: { userName: formData.name } });
        }
      }, 1000);
    } catch (error) {
      setIsError(true);
      setResponseMessage(error.response?.data?.msg || "Something went wrong");
    }
  };

  return (
    <main className="auth-page">
      <aside className="auth-aside">
        <div className="auth-aside-brand"><FiBookOpen aria-hidden="true" /> Smart Study</div>
        <div className="auth-aside-copy">
          <h1>Make time for what matters.</h1>
          <p>Build a study rhythm that works for you, stay on track, and see your progress take shape.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-indigo-100">
          <span className="flex items-center gap-2"><FiCheckCircle aria-hidden="true" /> Personal study plans</span>
          <span className="flex items-center gap-2"><FiClock aria-hidden="true" /> Focused sessions</span>
        </div>
      </aside>
      <section className="auth-content">
        <div className="auth-panel">
        <h2>{isSignup ? "Create your account" : "Welcome back"}</h2>
        <p>{isSignup ? "Start building a more consistent study routine." : "Log in to continue with your study plan."}</p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          {isSignup && (
            <div>
              <label htmlFor="auth-name">Name</label>
              <input
                id="auth-name"
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Your name"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your password"
            />
          </div>

          <button type="submit" className="auth-submit">
            {isSignup ? "Create account" : "Log in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          {isSignup ? "Already have an account?" : "Don't have an account?"}{" "}
          <button
            onClick={() => {
              setIsSignup(!isSignup);
              setResponseMessage(null);
            }}
            className="auth-switch hover:underline"
          >
            {isSignup ? "Log in" : "Sign up"}
          </button>
        </p>

        {responseMessage && (
          <div
            className={`mt-6 p-4 text-sm rounded break-words ${
              isError
                ? "border border-red-200 bg-red-50 text-red-800"
                : "border border-green-200 bg-green-50 text-green-800"
            }`}
          >
            <strong>{isError ? "Error" : "Success"}:</strong>
            <pre className="whitespace-pre-wrap break-all mt-1">
              {responseMessage}
            </pre>
          </div>
        )}
        </div>
      </section>
    </main>
  );
};

export default AuthForm;
