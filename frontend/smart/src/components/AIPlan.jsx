import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const AIPlan = () => {
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState('');
  const [subjects, setSubjects] = useState(['']);
  const [difficulties, setDifficulties] = useState(['']);
  const [availableHours, setAvailableHours] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const navigate = useNavigate();


  const handleSubjectChange = (index, value) => {
    const updated = [...subjects];
    updated[index] = value;
    setSubjects(updated);
  };

  const handleDifficultyChange = (index, value) => {
    const updated = [...difficulties];
    updated[index] = value;
    setDifficulties(updated);
  };

  const addSubject = () => {
    setSubjects([...subjects, '']);
    setDifficulties([...difficulties, '']);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const subjectNames = [];
    const difficultyObj = {};
    subjects.forEach((s, i) => {
      if (s.trim() !== '') {
        subjectNames.push(s);
        difficultyObj[s] = parseInt(difficulties[i]);
      }
    });

    const payload = {
      examName,
      examDate,
      hoursPerDay: parseInt(availableHours),
      subjects: subjectNames,      
      difficulty: difficultyObj, 
    };

    setIsGenerating(true);

    try {
       const token = localStorage.getItem("token");
      console.log("🎟️ Token:", token);
      const res = await fetch("http://localhost:5000/studyplans/generate/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:`Bearer ${token}`,
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setTimeout(() => {
          navigate("/dashboard");
        }, 1500);
      } else {
        alert("Failed to generate plan");
        setIsGenerating(false);
      }
    } catch (err) {
      console.error("Failed to generate plan", err);
      alert("Something went wrong!");
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-100 via-white to-green-100 p-6 flex justify-center items-start">
      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-lg w-full max-w-2xl">
        <h2 className="text-2xl font-bold mb-4 text-center">AI Study Plan Generator</h2>

        <label className="block mb-2 font-semibold">Exam Name</label>
        <input
          type="text"
          value={examName}
          onChange={(e) => setExamName(e.target.value)}
          className="w-full p-2 border rounded mb-4"
          required
        />

        <label className="block mb-2 font-semibold">Exam Date</label>
        <input
          type="date"
          value={examDate}
          onChange={(e) => setExamDate(e.target.value)}
          className="w-full p-2 border rounded mb-4"
          required
        />

        <label className="block mb-2 font-semibold">Total Available Hours</label>
        <input
          type="number"
          min={1}
          value={availableHours}
          onChange={(e) => setAvailableHours(e.target.value)}
          className="w-full p-2 border rounded mb-4"
          required
        />

        <h3 className="font-semibold mb-2">Subjects & Difficulty (1=Easy, 5=Hard)</h3>
        {subjects.map((subj, index) => (
          <div key={index} className="flex gap-2 mb-3">
            <input
              type="text"
              value={subj}
              onChange={(e) => handleSubjectChange(index, e.target.value)}
              placeholder="Subject Name"
              className="flex-1 p-2 border rounded"
              required
            />
            <input
              type="number"
              min="1"
              max="5"
              value={difficulties[index] || ''}
              onChange={(e) => handleDifficultyChange(index, e.target.value)}
              placeholder="1-5"
              className="w-20 p-2 border rounded"
              required
            />
          </div>
        ))}
        <button
          type="button"
          onClick={addSubject}
          className="text-blue-600 text-sm mb-4"
        >
          + Add Another Subject
        </button>

        <button
          type="submit"
          className="w-full bg-green-500 text-white py-2 rounded font-semibold hover:bg-green-600 transition"
        >
          {isGenerating ? "Generating Plan..." : "Generate Plan"}
        </button>

        {isGenerating && (
          <div className="mt-6 bg-gray-100 p-4 rounded text-center text-sm text-gray-700">
            Please wait while we generate your AI-powered study plan...
          </div>
        )}
      </form>
    </div>
  );
};

export default AIPlan;
