import { useState } from "react";
import { useNavigate } from "react-router-dom";
import bgImage from "./bg.jpg";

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
    <div className="min-h-screen bg-cover bg-center px-4 py-10" style={{ backgroundImage: `url(${bgImage})` }}>
      <form onSubmit={handleSubmit} className="mx-auto w-full max-w-2xl rounded-xl border border-white/20 bg-white/10 p-6 text-white shadow-lg backdrop-blur-lg">
        <h1 className="mb-5 text-center text-2xl font-bold">AI Study Schedule Generator</h1>
        <label className="mb-2 block font-semibold">Schedule name</label>
        <input className="mb-4 w-full rounded border bg-white/10 p-2" value={name} onChange={(event) => setName(event.target.value)} required />
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <label>Start date
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
          </label>
          <label>Preparation duration (days)
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="number" min="1" step="1" value={durationDays} onChange={(event) => setDurationDays(event.target.value)} required />
          </label>
          <label>Daily available study hours
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="number" min="0.5" max="24" step="0.5" value={dailyAvailableHours} onChange={(event) => setDailyAvailableHours(event.target.value)} required />
          </label>
          <label>Learning intensity
            <select className="mt-1 w-full rounded border bg-slate-800 p-2" value={intensity} onChange={(event) => setIntensity(event.target.value)}>
              <option value="light">Light</option>
              <option value="moderate">Moderate</option>
              <option value="intensive">Intensive</option>
            </select>
          </label>
        </div>

        <h2 className="mb-2 font-semibold">Subjects and difficulty (1–5)</h2>
        {subjects.map((subject, index) => (
          <div className="mb-2 flex gap-2" key={`subject-${index}`}>
            <input className="min-w-0 flex-1 rounded border bg-white/10 p-2" aria-label={`Subject ${index + 1}`} placeholder="Subject name" value={subject.name} onChange={(event) => updateSubject(index, "name", event.target.value)} required />
            <input className="w-24 rounded border bg-white/10 p-2" aria-label={`Difficulty ${index + 1}`} type="number" min="1" max="5" step="1" value={subject.difficulty} onChange={(event) => updateSubject(index, "difficulty", event.target.value)} required />
            {subjects.length > 1 && <button type="button" className="rounded border px-3" onClick={() => setSubjects((current) => current.filter((_, i) => i !== index))} aria-label={`Remove subject ${index + 1}`}>×</button>}
          </div>
        ))}
        <button type="button" className="mb-5 text-blue-200" onClick={() => setSubjects((current) => [...current, { name: "", difficulty: "3" }])}>+ Add subject</button>

        {error && <p role="alert" className="mb-4 rounded bg-red-900/70 p-3">{error}</p>}
        <button className="w-full rounded bg-green-600 py-2 font-semibold disabled:opacity-60" type="submit" disabled={isGenerating}>
          {isGenerating ? "Generating schedule..." : "Generate schedule"}
        </button>
        {isGenerating && <p role="status" className="mt-3 text-center">Generating and validating one schedule...</p>}
      </form>
    </div>
  );
};

export default AIPlan;
