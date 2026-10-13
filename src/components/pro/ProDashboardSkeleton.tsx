import React from 'react';

export const ProDashboardSkeleton: React.FC = () => {
  return (
    <div className="w-full max-w-xl mx-auto space-y-4 animate-pulse motion-reduce:animate-none">
      {/* Header Skeleton */}
      <div className="p-4 rounded-2xl bg-[#0D1527]/90 border border-amber-500/20 space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-5 w-32 bg-gray-800 rounded-lg" />
          <div className="h-6 w-24 bg-gray-800 rounded-full" />
        </div>
        <div className="h-4 w-48 bg-gray-800/60 rounded-md" />
        <div className="grid grid-cols-2 gap-2 pt-2">
          <div className="h-10 bg-gray-800/40 rounded-xl" />
          <div className="h-10 bg-gray-800/40 rounded-xl" />
        </div>
      </div>

      {/* Subscription Skeleton */}
      <div className="p-4 rounded-2xl bg-[#0D1527]/90 border border-amber-500/20 space-y-3">
        <div className="h-4 w-28 bg-gray-800 rounded-md" />
        <div className="h-8 w-44 bg-gray-800 rounded-lg" />
        <div className="h-2 w-full bg-gray-800 rounded-full" />
        <div className="h-11 w-full bg-gray-800 rounded-xl" />
      </div>

      {/* Stats Skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-3.5 rounded-xl bg-[#0D1527]/80 border border-gray-800/60 space-y-2">
            <div className="h-3 w-16 bg-gray-800 rounded" />
            <div className="h-6 w-12 bg-gray-800 rounded-md" />
          </div>
        ))}
      </div>

      {/* Content Skeleton */}
      <div className="p-4 rounded-2xl bg-[#0D1527]/90 border border-gray-800 space-y-3">
        <div className="h-5 w-36 bg-gray-800 rounded-md" />
        <div className="h-16 w-full bg-gray-800/50 rounded-xl" />
        <div className="h-16 w-full bg-gray-800/50 rounded-xl" />
      </div>
    </div>
  );
};
