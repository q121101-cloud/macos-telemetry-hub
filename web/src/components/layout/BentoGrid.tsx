import type React from 'react';

interface BentoGridProps {
  children: React.ReactNode;
}

export const BentoGrid: React.FC<BentoGridProps> = ({ children }) => {
  return (
    <main className="grid grid-cols-12 gap-4 sm:gap-5 lg:gap-6 max-w-[1600px] mx-auto pb-12">
      {children}
    </main>
  );
};
