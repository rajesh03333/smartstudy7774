import { useNavigate } from 'react-router-dom';
import { FiBookOpen, FiCalendar, FiEdit3, FiZap } from 'react-icons/fi';

const PlanModeSelection = () => {
  const navigate = useNavigate();

  const handleSelection = (mode) => {
    if (mode === 'custom') navigate('/custom-plan');
    else if (mode === 'ai') navigate('/ai-plan');
  };

  return (
    <main className="app-page">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">Study planner</p>
          <h1 className="page-heading">How would you like to plan?</h1>
          <p className="page-description">Start with a schedule that fits your goals and study routine.</p>
        </header>
        <div className="grid gap-4 md:grid-cols-2">
          <button
            onClick={() => handleSelection('custom')}
            className="surface-card flex min-h-40 flex-col items-start p-6 text-left transition hover:border-indigo-300 hover:shadow-md"
          >
            <span className="mb-4 grid h-10 w-10 place-items-center rounded-lg bg-indigo-50 text-indigo-700"><FiEdit3 aria-hidden="true" /></span>
            <span className="font-semibold text-slate-900">Create manually</span>
            <span className="mt-1 text-sm font-normal text-slate-500">Choose your subjects, dates, and study tasks.</span>
          </button>
          <button
            onClick={() => handleSelection('ai')}
            className="surface-card flex min-h-40 flex-col items-start p-6 text-left transition hover:border-indigo-300 hover:shadow-md"
          >
            <span className="mb-4 grid h-10 w-10 place-items-center rounded-lg bg-indigo-50 text-indigo-700"><FiZap aria-hidden="true" /></span>
            <span className="font-semibold text-slate-900">Generate with AI</span>
            <span className="mt-1 text-sm font-normal text-slate-500">Set your timeframe and let AI organize the plan.</span>
          </button>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            onClick={() => navigate('/schedules')}
            className="ui-button ui-button-secondary min-h-12 justify-start px-4"
          >
            <FiCalendar aria-hidden="true" /> View saved schedules
          </button>
          <button
            onClick={() => navigate('/documents')}
            className="ui-button ui-button-secondary min-h-12 justify-start px-4"
          >
            <FiBookOpen aria-hidden="true" /> Open Notes & Learning
          </button>
        </div>
      </div>
    </main>
  );
};

export default PlanModeSelection;