import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ExternalLink, Sparkles, X } from "lucide-react";
import { storage } from "../../lib/storage";

const STORAGE_KEY = "ascend_onboarding_completed";

const baseSteps = [
  {
    id: "welcome",
    title: "Welcome to Ascend",
    description: "Your daily productivity companion, right beside the pages you work on.",
    target: null,
  },
  {
    id: "progress",
    title: "See today's progress",
    description: "This quick summary shows how many of today's habits you have completed.",
    target: "progress",
  },
  {
    id: "habits",
    title: "Track your habits",
    description: "Tap a habit to update its status, or use the plus button to add one.",
    target: "habits",
  },
  {
    id: "tasks",
    title: "Manage today's tasks",
    description: "Add a to-do, filter your list, and check tasks off as you go.",
    target: "tasks",
  },
];

export default function OnboardingTour({ projectsAvailable, onClose }) {
  const steps = useMemo(() => {
    const list = [...baseSteps];
    if (projectsAvailable) {
      list.push({
        id: "projects",
        title: "Follow project progress",
        description: "See milestone completion at a glance. Select a project to open its milestone checklist.",
        target: "projects",
      });
    }
    list.push({
      id: "dashboard",
      title: "Go deeper on the web",
      description: "Open the account menu and choose Open Ascend for projects, milestones, checklists, and more.",
      target: "account",
    });
    return list;
  }, [projectsAvailable]);
  const [stepIndex, setStepIndex] = useState(0);
  const step = steps[stepIndex];

  useEffect(() => {
    const targets = document.querySelectorAll("[data-tour]");
    targets.forEach((target) => target.classList.remove("tour-highlight"));
    const target = step?.target && document.querySelector(`[data-tour="${step.target}"]`);
    if (target) {
      target.classList.add("tour-highlight");
      target.scrollIntoView({ behavior: "smooth", block: step.target === "account" ? "nearest" : "center" });
    }
    const onKeyDown = (event) => {
      if (event.key === "Escape") finish();
      if (event.key === "ArrowRight") setStepIndex((index) => Math.min(index + 1, steps.length - 1));
      if (event.key === "ArrowLeft") setStepIndex((index) => Math.max(index - 1, 0));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      target?.classList.remove("tour-highlight");
    };
  }, [step, steps.length]);

  const finish = async () => {
    await storage.set(STORAGE_KEY, true);
    onClose();
  };

  return (
    <div className="tour-layer" role="presentation">
      <div className="tour-backdrop" />
      <section className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-description">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="tour-eyebrow"><Sparkles size={13} /> ASCEND QUICK TOUR</div>
            <h2 id="tour-title" className="text-[17px] leading-tight font-extrabold text-text mt-2">{step.title}</h2>
          </div>
          <button className="btn-icon shrink-0" aria-label="Skip tutorial" onClick={finish}><X size={17} /></button>
        </div>
        <p id="tour-description" className="text-[13px] text-text-secondary mt-2.5 leading-relaxed">{step.description}</p>
        {step.id === "dashboard" && <div className="tour-hint"><ExternalLink size={14} /> Available from your account menu</div>}
        <div className="flex items-center justify-between mt-5 gap-3">
          <span className="text-[11px] font-semibold text-text-muted">{stepIndex + 1} of {steps.length}</span>
          <div className="flex items-center gap-2">
            {stepIndex > 0 && <button className="btn-secondary" onClick={() => setStepIndex((index) => index - 1)}><ArrowLeft size={14} /> Back</button>}
            {stepIndex < steps.length - 1 ? (
              <button className="btn-primary" onClick={() => setStepIndex((index) => index + 1)}>Next <ArrowRight size={14} /></button>
            ) : (
              <button className="btn-primary" onClick={finish}><Check size={15} /> Finish</button>
            )}
          </div>
        </div>
        <div className="tour-progress" aria-hidden="true"><span style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }} /></div>
      </section>
    </div>
  );
}

export { STORAGE_KEY as ONBOARDING_STORAGE_KEY };
