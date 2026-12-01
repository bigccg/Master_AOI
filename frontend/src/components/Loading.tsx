import React from 'react';

const Loading: React.FC<{ label?: string }> = ({ label = 'กำลังโหลดข้อมูล / Loading...' }) => {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3 text-base-content/70">
      <span className="loading loading-spinner loading-lg text-primary" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
};

export default Loading;
