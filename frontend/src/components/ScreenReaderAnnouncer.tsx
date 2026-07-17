import React, { createContext, useContext, useState, useCallback } from "react";
import { VisuallyHidden } from "@chakra-ui/react";

interface AnnouncerContextType {
  announce: (message: string, priority?: "polite" | "assertive") => void;
}

const AnnouncerContext = createContext<AnnouncerContextType | undefined>(
  undefined,
);

export const useAnnouncer = () => {
  const context = useContext(AnnouncerContext);
  if (!context) {
    throw new Error("useAnnouncer must be used within AnnouncerProvider");
  }
  return context;
};

interface AnnouncerProviderProps {
  children: React.ReactNode;
}

export const AnnouncerProvider: React.FC<AnnouncerProviderProps> = ({
  children,
}) => {
  const [politeMessage, setPoliteMessage] = useState("");
  const [assertiveMessage, setAssertiveMessage] = useState("");

  const announce = useCallback(
    (message: string, priority: "polite" | "assertive" = "polite") => {
      if (priority === "assertive") {
        setAssertiveMessage("");
        setTimeout(() => setAssertiveMessage(message), 100);
      } else {
        setPoliteMessage("");
        setTimeout(() => setPoliteMessage(message), 100);
      }
    },
    [],
  );

  return (
    <AnnouncerContext.Provider value={{ announce }}>
      {children}
      <VisuallyHidden>
        <div role="status" aria-live="polite" aria-atomic="true">
          {politeMessage}
        </div>
        <div role="alert" aria-live="assertive" aria-atomic="true">
          {assertiveMessage}
        </div>
      </VisuallyHidden>
    </AnnouncerContext.Provider>
  );
};
