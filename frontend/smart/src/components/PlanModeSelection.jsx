import React from 'react';
import { useNavigate } from 'react-router-dom';
import bgImage from './bg.jpg';

const PlanModeSelection = () => {
  const navigate = useNavigate();

  const handleSelection = (mode) => {
    if (mode === 'custom') navigate('/custom-plan');
    else if (mode === 'ai') navigate('/ai-plan');
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-cover bg-center"
      style={{ backgroundImage: `url(${bgImage})` }}
    >
      <div className="bg-white/10 backdrop-blur-lg p-10 rounded-xl shadow-xl text-center space-y-8 max-w-md border border-white/20">
        <h1 className="text-3xl font-bold text-white">Create Your Study Plan</h1>
        <p className="text-gray-300">Choose how you'd like to generate your study plan</p>

        <div className="space-y-4">
          <button
            onClick={() => handleSelection('custom')}
            className="w-full bg-blue-600 text-white font-semibold py-3 rounded-lg hover:bg-blue-700 transition duration-300"
          >
            📋 Create Plan Manually
          </button>

          <button
            onClick={() => handleSelection('ai')}
            className="w-full bg-purple-600 text-white font-semibold py-3 rounded-lg hover:bg-purple-700 transition duration-300"
          >
            🤖 Generate Plan with AI
          </button>
          <button
            onClick={() => navigate('/schedules')}
            className="w-full border border-white/50 text-white font-semibold py-3 rounded-lg hover:bg-white/10 transition duration-300"
          >
            View Saved Schedules
          </button>
          <button
            onClick={() => navigate('/documents')}
            className="w-full border border-white/50 text-white font-semibold py-3 rounded-lg hover:bg-white/10 transition duration-300"
          >
            Notes & Documents
          </button>
        </div>
      </div>
    </div>
  );
};

export default PlanModeSelection;