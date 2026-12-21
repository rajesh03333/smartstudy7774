import { useEffect, useState } from "react";

const formatDuration = (seconds) => {
  const totalSeconds = Math.max(0, Math.floor(seconds || 0));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const remainder = String(totalSeconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${remainder}`;
};

const playNotificationSound = () => {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.12, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.25);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => context.close();
    oscillator.start();
    oscillator.stop(context.currentTime + 0.25);
  } catch (error) {
    console.warn("Could not play study timer notification:", error);
  }
};

const StudySessionTimer = ({
  task,
  scheduleId,
  activeSession,
  onAction,
  isBusy,
}) => {
  const [now, setNow] = useState(Date.now());
  const sameTask = activeSession &&
    String(activeSession.scheduleId) === String(scheduleId) &&
    String(activeSession.taskId) === String(task.taskId) &&
    activeSession.scheduledDate === task.scheduledDate;
  const unfinished = activeSession && activeSession.status !== "finished";
  const isCurrentSession = Boolean(sameTask && unfinished);
  const isFinishedSession = Boolean(sameTask && activeSession.status === "finished");
  const plannedDurationSeconds = isCurrentSession || isFinishedSession
    ? activeSession.plannedDurationSeconds
    : Math.round(Number(task.hours || 0) * 3600);
  const elapsedSeconds = isCurrentSession
    ? activeSession.elapsedSeconds +
      (activeSession.status === "running"
        ? Math.max(0, Math.floor((now - activeSession.receivedAt) / 1000))
        : 0)
    : isFinishedSession
      ? activeSession.elapsedSeconds
      : 0;
  const targetReached = plannedDurationSeconds > 0 &&
    elapsedSeconds >= plannedDurationSeconds;

  useEffect(() => {
    if (!isCurrentSession || activeSession.status !== "running") return undefined;
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [isCurrentSession, activeSession?.id, activeSession?.status, activeSession?.receivedAt]);

  useEffect(() => {
    if (!isCurrentSession || !targetReached || !activeSession.id) return;
    const notificationKey = `study-session-target-${activeSession.id}`;
    if (window.sessionStorage.getItem(notificationKey)) return;
    window.sessionStorage.setItem(notificationKey, "played");
    playNotificationSound();
  }, [isCurrentSession, targetReached, activeSession?.id]);

  if (isCurrentSession || isFinishedSession) {
    return (
      <div className="timer-panel mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">
              <span className="capitalize">Session {activeSession.status}</span>
            </p>
            <p className="font-mono text-lg" aria-live="off">
              {formatDuration(elapsedSeconds)}
              <span className="ml-2 text-xs font-sans text-gray-500">
                / {formatDuration(plannedDurationSeconds)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeSession.status === "running" && (
              <button
                type="button"
                className="ui-button border border-amber-200 bg-amber-50 text-amber-800 disabled:opacity-60"
                disabled={isBusy}
                onClick={() => onAction("pause", task)}
              >
                Pause
              </button>
            )}
            {activeSession.status === "paused" && (
              <button
                type="button"
                className="ui-button border border-green-200 bg-green-50 text-green-800 disabled:opacity-60"
                disabled={isBusy}
                onClick={() => onAction("resume", task)}
              >
                Resume
              </button>
            )}
            {unfinished && (
              <button
                type="button"
                className="ui-button ui-button-primary disabled:opacity-60"
                disabled={isBusy}
                onClick={() => onAction("finish", task)}
              >
                Finish
              </button>
            )}
            {isFinishedSession && (
              <button
                type="button"
                className="ui-button ui-button-primary disabled:opacity-60"
                disabled={isBusy || Boolean(unfinished)}
                onClick={() => onAction("start", task)}
              >
                Start new session
              </button>
            )}
          </div>
        </div>
        {targetReached && (
          <p role="status" className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-800">
            Your planned study time is complete! You can continue or finish the session.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {unfinished && (
        <p className="text-xs text-gray-600">
          Your {activeSession.status} session for {activeSession.subject}
          {activeSession.topic ? ` — ${activeSession.topic}` : ""} must be managed before starting another.
        </p>
      )}
      <button
        type="button"
        className="ui-button ui-button-primary disabled:cursor-not-allowed disabled:opacity-50"
        disabled={isBusy || Boolean(unfinished) || !task.taskId}
        onClick={() => onAction("start", task)}
      >
        Start study session
      </button>
      {!task.taskId && (
        <span className="text-xs text-gray-500">Timer unavailable for this legacy task.</span>
      )}
    </div>
  );
};

export default StudySessionTimer;
