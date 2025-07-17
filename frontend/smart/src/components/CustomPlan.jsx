import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const CustomPlan = () => {
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState('');
  const [subjectPlans, setSubjectPlans] = useState([{ name: '', totalHours: '' }]);
  const [isGenerating, setIsGenerating] = useState(false);
  const navigate = useNavigate();

  const handleChange = (index, field, value) => {
    const updated = [...subjectPlans];
    updated[index][field] = value;
    setSubjectPlans(updated);
  };

  const addSubject = () => {
    setSubjectPlans([...subjectPlans, { name: '', totalHours: '' }]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsGenerating(true);

    const today = new Date().toISOString().split('T')[0];

    const payload = {
      examName,
      examDate,
      subjectPlans: subjectPlans.map(subj => ({
        subject: subj.name,
        hours: parseInt(subj.totalHours)
      })),
      today,
    };

    console.log('📦 Custom Plan Payload:', payload);

    try {
      const token = localStorage.getItem("token");
      const res = await fetch("http://localhost:5000/studyplans/create/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        console.log("✅ Plan successfully generated");
        setTimeout(() => {
          navigate("/dashboard");
        }, 1500);
      } else {
        alert("❌ Failed to generate plan");
        setIsGenerating(false);
      }
    } catch (err) {
      console.error("❌ Error generating plan:", err);
      alert("Something went wrong!");
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-100 via-white to-blue-100 p-6 flex justify-center items-start">
      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-lg w-full max-w-2xl">
        <h2 className="text-2xl font-bold mb-4 text-center">Create Your Custom Plan</h2>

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

        <h3 className="font-semibold mb-2">Subjects and Total Hours</h3>
        {subjectPlans.map((subj, index) => (
          <div key={index} className="flex gap-2 mb-3">
            <input
              type="text"
              value={subj.name}
              onChange={(e) => handleChange(index, 'name', e.target.value)}
              placeholder="Subject Name"
              className="flex-1 p-2 border rounded"
              required
            />
            <input
              type="number"
              value={subj.totalHours}
              onChange={(e) => handleChange(index, 'totalHours', e.target.value)}
              placeholder="Hours"
              className="w-24 p-2 border rounded"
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
          disabled={isGenerating}
          className="w-full bg-purple-500 text-white py-2 rounded font-semibold hover:bg-purple-600 transition"
        >
          {isGenerating ? "Saving..." : "Save Plan"}
        </button>
      </form>
    </div>
  );
};

export default CustomPlan;
