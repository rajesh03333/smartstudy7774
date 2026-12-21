import { useState } from "react";
import { useNavigate } from "react-router-dom";

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const AIPlan = () => {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [durationDays, setDurationDays] = useState("14");
  const [dailyAvailableHours, setDailyAvailableHours] = useState("4");
  const [intensity, setIntensity] = useState("moderate");
  const [subjects, setSubjects] = useState([{ name: "", difficulty: "3" }]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");

  const updateSubject = (index, field, value) => {
    setSubjects((current) => current.map((subject, i) => i === index ? { ...subject, [field]: value } : subject));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsGenerating(true);
    try {
      const response = await fetch("http://localhost:5000/api/schedules/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          name,
          startDate,
          durationDays: Number(durationDays),
          dailyAvailableHours: Number(dailyAvailableHours),
          intensity,
          subjects: subjects.map((subject) => ({
            name: subject.name.trim(),
            difficulty: Number(subject.difficulty),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate schedule");
      navigate(`/dashboard/${data.schedule._id}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <main className="app-page form-page">
      <form onSubmit={handleSubmit} className="form-card max-w-2xl">
        <header className="mb-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">AI planner</p>
          <h1 className="page-heading">Build your study schedule</h1>
          <p className="page-description">Set your timeframe and study preferences. We’ll organize your subjects into a practical plan.</p>
        </header>
        <label htmlFor="ai-schedule-name" className="mb-2 block text-sm font-semibold text-slate-700">Schedule name</label>
        <input id="ai-schedule-name" className="mb-4 w-full rounded border bg-white/10 p-2" placeholder="e.g. Biology final preparation" value={name} onChange={(event) => setName(event.target.value)} required />
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Start date
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
          </label>
          <label className="text-sm font-medium text-slate-700">Preparation duration (days)
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="number" min="1" step="1" value={durationDays} onChange={(event) => setDurationDays(event.target.value)} required />
          </label>
          <label className="text-sm font-medium text-slate-700">Daily available study hours
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="number" min="0.5" max="24" step="0.5" value={dailyAvailableHours} onChange={(event) => setDailyAvailableHours(event.target.value)} required />
          </label>
          <label className="text-sm font-medium text-slate-700">Learning intensity
            <select className="mt-1 w-full rounded border bg-slate-800 p-2" value={intensity} onChange={(event) => setIntensity(event.target.value)}>
              <option value="light">Light</option>
              <option value="moderate">Moderate</option>
              <option value="intensive">Intensive</option>
            </select>
          </label>
        </div>

        <h2 className="form-section-title">Subjects and difficulty (1–5)</h2>
        {subjects.map((subject, index) => (
          <div className="mb-2 flex gap-2" key={`subject-${index}`}>
            <input className="min-w-0 flex-1 rounded border bg-white/10 p-2" aria-label={`Subject ${index + 1}`} placeholder="e.g. Biology" value={subject.name} onChange={(event) => updateSubject(index, "name", event.target.value)} required />
            <label className="sr-only" htmlFor={`ai-difficulty-${index}`}>Difficulty for subject {index + 1}</label>
            <input id={`ai-difficulty-${index}`} className="w-24 rounded border bg-white/10 p-2" aria-label={`Difficulty ${index + 1}`} type="number" min="1" max="5" step="1" value={subject.difficulty} onChange={(event) => updateSubject(index, "difficulty", event.target.value)} required />
            {subjects.length > 1 && <button type="button" className="ui-button ui-button-secondary" onClick={() => setSubjects((current) => current.filter((_, i) => i !== index))} aria-label={`Remove subject ${index + 1}`}>Remove</button>}
          </div>
        ))}
        <button type="button" className="mb-5 text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => setSubjects((current) => [...current, { name: "", difficulty: "3" }])}>+ Add subject</button>

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button className="ui-button ui-button-primary w-full disabled:opacity-60" type="submit" disabled={isGenerating}>
          {isGenerating ? "Generating schedule..." : "Generate schedule"}
        </button>
        {isGenerating && <p role="status" className="mt-3 text-center text-sm text-slate-500">Generating and validating one schedule...</p>}
      </form>
    </main>
  );
};

export default AIPlan;
