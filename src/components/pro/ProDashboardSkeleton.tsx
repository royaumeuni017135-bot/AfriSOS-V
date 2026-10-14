import React from 'react';

export const ProDashboardSkeleton: React.FC = () => {
  return (
    <div className="w-full space-y-4 animate-pulse motion-reduce:animate-none">
      {/* Header Skeleton */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-5 w-36 bg-gray-200 dark:bg-gray-800 rounded-lg" />
          <div className="h-6 w-24 bg-gray-200 dark:bg-gray-800 rounded-full" />
        </div>
        <div className="h-4 w-48 bg-gray-100 dark:bg-gray-800/60 rounded-md" />
        <div className="grid grid-cols-2 gap-2 pt-2">
          <div className="h-10 bg-gray-100 dark:bg-gray-800/40 rounded-xl" />
          <div className="h-10 bg-gray-100 dark:bg-gray-800/40 rounded-xl" />
        </div>
      </div>

      {/* Stats Skeleton */}
      <div className="grid grid-cols-2 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-3.5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 space-y-2">
            <div className="h-3 w-16 bg-gray-200 dark:bg-gray-800 rounded" />
            <div className="h-6 w-12 bg-gray-200 dark:bg-gray-800 rounded-md" />
          </div>
        ))}
      </div>

      {/* Content Skeleton */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 space-y-3">
        <div className="h-5 w-36 bg-gray-200 dark:bg-gray-800 rounded-md" />
        <div className="h-14 w-full bg-gray-100 dark:bg-gray-800/50 rounded-xl" />
        <div className="h-14 w-full bg-gray-100 dark:bg-gray-800/50 rounded-xl" />
      </div>
    </div>
  );
};
