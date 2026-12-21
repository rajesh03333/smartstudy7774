import { useState } from "react";
import { useNavigate } from "react-router-dom";

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const CustomPlan = () => {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState("");
  const [dailyAvailableHours, setDailyAvailableHours] = useState("4");
  const [subjects, setSubjects] = useState([{ name: "", difficulty: "3" }]);
  const [tasks, setTasks] = useState([{ subject: "", topic: "", scheduledDate: "", duration: "" }]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const updateSubject = (index, field, value) => {
    setSubjects((current) => current.map((subject, i) => i === index ? { ...subject, [field]: value } : subject));
  };
  const updateTask = (index, field, value) => {
    setTasks((current) => current.map((task, i) => i === index ? { ...task, [field]: value } : task));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      const response = await fetch("http://localhost:5000/api/schedules", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          name,
          startDate,
          endDate,
          dailyAvailableHours: Number(dailyAvailableHours),
          subjects: subjects.map((subject) => ({
            name: subject.name.trim(),
            difficulty: Number(subject.difficulty),
          })),
          tasks: tasks.map((task) => ({
            ...task,
            duration: Number(task.duration),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save schedule");
      navigate(`/dashboard/${data.schedule._id}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="app-page form-page">
      <form onSubmit={handleSubmit} className="form-card max-w-3xl">
        <header className="mb-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">Manual planner</p>
          <h1 className="page-heading">Create your study schedule</h1>
          <p className="page-description">Choose your study dates, list your subjects, then add the topics you want to cover.</p>
        </header>
        <label htmlFor="manual-schedule-name" className="mb-2 block text-sm font-semibold text-slate-700">Schedule name</label>
        <input id="manual-schedule-name" className="mb-4 w-full rounded border bg-white/10 p-2" placeholder="e.g. Biology final preparation" value={name} onChange={(event) => setName(event.target.value)} required />
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Start date
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
          </label>
          <label className="text-sm font-medium text-slate-700">End date
            <input className="mt-1 w-full rounded border bg-white/10 p-2" type="date" min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} required />
          </label>
        </div>
        <label className="mb-5 block text-sm font-medium text-slate-700">Daily available study hours
          <input
            className="mt-1 w-full rounded border bg-white/10 p-2"
            type="number"
            min="0.5"
            max="24"
            step="0.5"
            value={dailyAvailableHours}
            onChange={(event) => setDailyAvailableHours(event.target.value)}
            required
          />
        </label>

        <h2 className="form-section-title">Subjects and difficulty (1–5)</h2>
        {subjects.map((subject, index) => (
          <div className="mb-2 flex gap-2" key={`subject-${index}`}>
            <input className="min-w-0 flex-1 rounded border bg-white/10 p-2" aria-label={`Subject ${index + 1}`} placeholder="e.g. Chemistry" value={subject.name} onChange={(event) => updateSubject(index, "name", event.target.value)} required />
            <label className="sr-only" htmlFor={`manual-difficulty-${index}`}>Difficulty for subject {index + 1}</label>
            <input id={`manual-difficulty-${index}`} className="w-24 rounded border bg-white/10 p-2" aria-label={`Difficulty ${index + 1}`} type="number" min="1" max="5" step="1" value={subject.difficulty} onChange={(event) => updateSubject(index, "difficulty", event.target.value)} required />
            {subjects.length > 1 && <button type="button" className="ui-button ui-button-secondary" onClick={() => setSubjects((current) => current.filter((_, i) => i !== index))} aria-label={`Remove subject ${index + 1}`}>Remove</button>}
          </div>
        ))}
        <button type="button" className="mb-5 text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => setSubjects((current) => [...current, { name: "", difficulty: "3" }])}>+ Add subject</button>

        <h2 className="form-section-title">Study tasks</h2>
        {tasks.map((task, index) => (
          <div className="mb-3 grid gap-2 sm:grid-cols-4" key={`task-${index}`}>
            <select className="rounded border bg-slate-800 p-2" aria-label={`Task subject ${index + 1}`} value={task.subject} onChange={(event) => updateTask(index, "subject", event.target.value)} required>
              <option value="">Select subject</option>
              {subjects.filter((subject) => subject.name.trim()).map((subject, subjectIndex) => <option key={`${subject.name}-${subjectIndex}`} value={subject.name.trim()}>{subject.name.trim()}</option>)}
            </select>
            <input className="rounded border bg-white/10 p-2" aria-label={`Topic ${index + 1}`} placeholder="Topic to study" value={task.topic} onChange={(event) => updateTask(index, "topic", event.target.value)} required />
            <input className="rounded border bg-white/10 p-2" aria-label={`Task date ${index + 1}`} type="date" min={startDate} max={endDate || undefined} value={task.scheduledDate} onChange={(event) => updateTask(index, "scheduledDate", event.target.value)} required />
            <div className="flex gap-2">
              <input className="min-w-0 flex-1 rounded border bg-white/10 p-2" aria-label={`Duration hours ${index + 1}`} type="number" min="0.01" max="24" step="0.25" placeholder="Hours" value={task.duration} onChange={(event) => updateTask(index, "duration", event.target.value)} required />
              {tasks.length > 1 && <button type="button" className="ui-button ui-button-secondary" onClick={() => setTasks((current) => current.filter((_, i) => i !== index))} aria-label={`Remove task ${index + 1}`}>Remove</button>}
            </div>
          </div>
        ))}
        <button type="button" className="mb-5 block text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => setTasks((current) => [...current, { subject: "", topic: "", scheduledDate: "", duration: "" }])}>+ Add task</button>

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button className="ui-button ui-button-primary w-full disabled:opacity-60" type="submit" disabled={isSaving}>
          {isSaving ? "Saving schedule..." : "Save schedule"}
        </button>
      </form>
    </main>
  );
};

export default CustomPlan;
