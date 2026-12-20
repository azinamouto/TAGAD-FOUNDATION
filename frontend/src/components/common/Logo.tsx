import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  showSubtitle = true,
  className = '',
}) => {
  return (
    <div className={`gad-pub-identity ${className}`}>
      <img
        src="/portal/seal.png"
        alt="Municipality of Talibon municipal seal"
        className="gad-pub-seal"
        width={40}
        height={40}
      />
      <div className="gad-pub-identity-text">
        <span className="gad-pub-identity-title">GAD-SDD</span>
        {showSubtitle && (
          <span className="gad-pub-identity-sub">Municipality of Talibon</span>
        )}
      </div>
    </div>
  );
};
