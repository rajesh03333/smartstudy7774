import React from 'react';
import { useNavigate } from 'react-router-dom';

const PlanModeSelection = () => {
  const navigate = useNavigate();

  const handleSelection = (mode) => {
    if (mode === 'custom') navigate('/custom-plan');
    else if (mode === 'ai') navigate('/ai-plan');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-300 via-pink-200 to-yellow-100 flex items-center justify-center">
      <div className="bg-white/80 backdrop-blur-md p-10 rounded-xl shadow-xl text-center space-y-8 max-w-md">
        <h1 className="text-3xl font-bold text-gray-800">Create Your Study Plan</h1>
        <p className="text-gray-600">Choose how you'd like to generate your study plan</p>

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
        </div>
      </div>
    </div>
  );
};

export default PlanModeSelection;