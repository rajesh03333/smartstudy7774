import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const formatDate = (value) => {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString();
};

const Schedules = () => {
  const navigate = useNavigate();
  const [schedules, setSchedules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchSchedules = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/schedules", {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load schedules");
        setSchedules(data.schedules);
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setIsLoading(false);
      }
    };
    fetchSchedules();
  }, []);

  return (
    <main className="app-page">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="page-heading">My study schedules</h1>
            <p className="page-description">View and switch between your saved plans.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="ui-button ui-button-secondary" onClick={() => navigate("/custom-plan")}>
              Create manually
            </button>
            <button className="ui-button ui-button-primary" onClick={() => navigate("/ai-plan")}>
              Generate with AI
            </button>
          </div>
        </header>

        {isLoading && <p role="status" className="surface-card p-5 text-sm text-slate-600">Loading schedules...</p>}
        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {!isLoading && !error && schedules.length === 0 && (
          <section className="surface-card p-8 text-center">
            <h2 className="text-xl font-semibold">No saved schedules yet</h2>
            <p className="mt-2 text-gray-600">Create a manual or AI-generated schedule to get started.</p>
          </section>
        )}
        <section className="grid gap-4 md:grid-cols-2">
          {schedules.map((schedule) => (
            <article key={schedule._id} className="surface-card p-5">
              <h2 className="text-lg font-semibold tracking-tight">{schedule.name || schedule.examName}</h2>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm text-gray-600">
                <dt>Start date</dt><dd className="text-right font-medium text-slate-700">{formatDate(schedule.startDate)}</dd>
                <dt>End date</dt><dd className="text-right font-medium text-slate-700">{formatDate(schedule.endDate || schedule.examDate)}</dd>
                <dt>Created</dt><dd className="text-right font-medium text-slate-700">{formatDate(schedule.createdAt)}</dd>
              </dl>
              <button
                className="ui-button ui-button-primary mt-5 w-full sm:w-auto"
                onClick={() => navigate(`/dashboard/${schedule._id}`)}
              >
                Open schedule
              </button>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
};

export default Schedules;
