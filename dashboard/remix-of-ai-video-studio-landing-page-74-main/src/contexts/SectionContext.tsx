import { createContext, useContext, useState, ReactNode } from "react";

export type SectionType = "secondary" | "university";

interface SectionContextType {
  activeSection: SectionType;
  setActiveSection: (section: SectionType) => void;
  sectionLabel: string;
}

const SectionContext = createContext<SectionContextType | null>(null);

export function SectionProvider({ children }: { children: ReactNode }) {
  const [activeSection, setActiveSection] = useState<SectionType>("secondary");

  const sectionLabel = activeSection === "secondary" ? "الثانوي العام" : "الجامعات";

  return (
    <SectionContext.Provider value={{ activeSection, setActiveSection, sectionLabel }}>
      {children}
    </SectionContext.Provider>
  );
}

export function useSection() {
  const ctx = useContext(SectionContext);
  if (!ctx) throw new Error("useSection must be used within SectionProvider");
  return ctx;
}
