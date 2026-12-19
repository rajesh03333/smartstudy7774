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
    <main className="min-h-screen bg-gradient-to-br from-indigo-100 via-pink-50 to-yellow-100 p-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">My Study Schedules</h1>
            <p className="mt-1 text-gray-600">View and manage your saved schedules.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="rounded bg-emerald-600 px-4 py-2 text-white" onClick={() => navigate("/documents")}>
              Notes
            </button>
            <button className="rounded bg-blue-600 px-4 py-2 text-white" onClick={() => navigate("/custom-plan")}>
              Create manually
            </button>
            <button className="rounded bg-purple-600 px-4 py-2 text-white" onClick={() => navigate("/ai-plan")}>
              Generate with AI
            </button>
            <button className="rounded border border-gray-500 px-4 py-2" onClick={() => navigate("/PlanModeSelection")}>
              Back
            </button>
          </div>
        </header>

        {isLoading && <p role="status">Loading schedules...</p>}
        {error && <p role="alert" className="rounded bg-red-100 p-4 text-red-800">{error}</p>}
        {!isLoading && !error && schedules.length === 0 && (
          <section className="rounded-xl bg-white p-8 text-center shadow">
            <h2 className="text-xl font-semibold">No saved schedules yet</h2>
            <p className="mt-2 text-gray-600">Create a manual or AI-generated schedule to get started.</p>
          </section>
        )}
        <section className="grid gap-4 md:grid-cols-2">
          {schedules.map((schedule) => (
            <article key={schedule._id} className="rounded-xl bg-white p-5 shadow">
              <h2 className="text-xl font-semibold">{schedule.name || schedule.examName}</h2>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm text-gray-600">
                <dt>Start date</dt><dd>{formatDate(schedule.startDate)}</dd>
                <dt>End date</dt><dd>{formatDate(schedule.endDate || schedule.examDate)}</dd>
                <dt>Created</dt><dd>{formatDate(schedule.createdAt)}</dd>
              </dl>
              <button
                className="mt-5 rounded bg-indigo-600 px-4 py-2 text-white"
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
