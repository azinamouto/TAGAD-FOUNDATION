import React from 'react';

interface MunicipalStaffIllustrationProps {
  className?: string;
}

/**
 * Flat illustration of three municipal office staff wearing ID lanyards
 * (clipboard, laptop, folders) with a wall chart, filing cabinet and plant.
 * Decorative: the parent provides the accessible description.
 */
export const MunicipalStaffIllustration: React.FC<MunicipalStaffIllustrationProps> = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 440 250"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    focusable="false"
  >
    {/* Floor */}
    <ellipse cx="220" cy="236" rx="200" ry="12" fill="#FFFFFF" opacity=".22" />
    <ellipse cx="220" cy="150" rx="190" ry="78" fill="#FFFFFF" opacity=".12" />

    {/* Wall chart */}
    <g>
      <rect x="176" y="14" width="88" height="50" rx="7" fill="#FFFFFF" />
      <rect x="176" y="14" width="88" height="50" rx="7" fill="none" stroke="#D8CBFA" />
      <rect x="190" y="40" width="9" height="16" rx="2" fill="#B9A4F5" />
      <rect x="204" y="30" width="9" height="26" rx="2" fill="#5A2FC2" />
      <rect x="218" y="22" width="9" height="34" rx="2" fill="#FFB81C" />
      <rect x="232" y="34" width="9" height="22" rx="2" fill="#B9A4F5" />
      <rect x="246" y="27" width="9" height="29" rx="2" fill="#5A2FC2" />
    </g>

    {/* Plant */}
    <g>
      <path d="M44 196c-14-10-18-26-12-38 10 6 16 20 12 38z" fill="#3E9C6B" />
      <path d="M48 196c4-18 16-30 30-30-2 16-14 28-30 30z" fill="#57B884" />
      <path d="M46 198c-4-20 0-38 8-46 6 12 4 32-8 46z" fill="#2F8558" />
      <path d="M34 196h26l-4 34H38z" fill="#FFB81C" />
      <rect x="32" y="194" width="30" height="6" rx="2" fill="#F2A400" />
    </g>

    {/* Person 1 — standing with clipboard */}
    <g>
      <rect x="83" y="182" width="9" height="46" rx="3" fill="#B9A4F5" />
      <rect x="98" y="182" width="9" height="46" rx="3" fill="#B9A4F5" />
      <path d="M79 230h15v5H76a3 3 0 0 1 3-5zM96 230h15a3 3 0 0 1 3 5H96z" fill="#1C1033" />
      <path d="M74 136c0-11 9-20 21-20s21 9 21 20v50H74z" fill="#F7F3FF" />
      <rect x="91" y="106" width="8" height="12" rx="3" fill="#8A5537" />
      <circle cx="95" cy="98" r="14" fill="#8A5537" />
      <path d="M80 98c-2-14 8-22 17-21 10 0 16 8 13 18-6-6-14-8-22-6-4 1-6 4-8 9z" fill="#1C1033" />
      <path d="M81 100c-4 16 2 26 14 26s18-10 14-26c-2 10-8 16-14 16s-12-6-14-16z" fill="#1C1033" />
      <path d="M87 118l8 22 8-22" fill="none" stroke="#FFB81C" strokeWidth="2.4" strokeLinejoin="round" />
      <rect x="89.5" y="139" width="11" height="14" rx="2" fill="#FFFFFF" stroke="#5A2FC2" strokeWidth="1.4" />
      <rect x="92" y="142" width="6" height="2" rx="1" fill="#5A2FC2" />
      <path d="M112 130c6 10 8 18 6 24" fill="none" stroke="#F7F3FF" strokeWidth="9" strokeLinecap="round" />
      <rect x="106" y="138" width="24" height="31" rx="3" fill="#FFFFFF" stroke="#1C1033" strokeWidth="1.6" />
      <rect x="113" y="135" width="10" height="5" rx="1.5" fill="#1C1033" />
      <path d="M111 148h14M111 154h14M111 160h9" stroke="#B9A4F5" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="123" cy="160" r="3" fill="#FFB81C" />
      <circle cx="116" cy="157" r="4" fill="#8A5537" />
    </g>

    {/* Desk, laptop and folders */}
    <g>
      <rect x="170" y="196" width="100" height="38" rx="3" fill="#4A23A8" />
      <rect x="160" y="188" width="120" height="9" rx="3" fill="#2A1260" />
    </g>

    {/* Person 2 — seated at laptop */}
    <g>
      <path d="M194 156c0-12 11-22 26-22s26 10 26 22v32h-52z" fill="#FFB81C" />
      <rect x="216" y="124" width="8" height="12" rx="3" fill="#6B3F26" />
      <circle cx="220" cy="114" r="15" fill="#6B3F26" />
      <path d="M204 112c-2-14 8-22 17-22 11 0 18 8 16 20-4-8-12-11-20-10-6 1-10 5-13 12z" fill="#1C1033" />
      <path d="M211 136l9 18 9-18" fill="none" stroke="#5A2FC2" strokeWidth="2.4" strokeLinejoin="round" />
      <rect x="214.5" y="152" width="11" height="13" rx="2" fill="#FFFFFF" stroke="#5A2FC2" strokeWidth="1.4" />
      <rect x="200" y="164" width="42" height="25" rx="3" fill="#ECE3FF" />
      <circle cx="221" cy="176" r="3" fill="#5A2FC2" />
      <rect x="194" y="186" width="54" height="4" rx="2" fill="#D8CBFA" />
      <rect x="250" y="181" width="24" height="7" rx="1.5" fill="#FFB81C" />
      <rect x="252" y="176" width="22" height="6" rx="1.5" fill="#FFFFFF" />
    </g>

    {/* Person 3 — standing with folders */}
    <g>
      <rect x="320" y="182" width="9" height="46" rx="3" fill="#1C1033" />
      <rect x="335" y="182" width="9" height="46" rx="3" fill="#1C1033" />
      <path d="M316 230h15v5h-18a3 3 0 0 1 3-5zM333 230h15a3 3 0 0 1 3 5h-18z" fill="#2A1260" />
      <path d="M311 138c0-12 9-21 21-21s21 9 21 21v48h-42z" fill="#7B54E0" />
      <path d="M326 118l6 14 6-14z" fill="#FFFFFF" />
      <rect x="328" y="106" width="8" height="12" rx="3" fill="#E8B48F" />
      <circle cx="332" cy="98" r="14" fill="#E8B48F" />
      <path d="M318 96c0-12 8-18 15-18 9 0 15 6 14 16-6-4-14-6-22-4-3 1-5 3-7 6z" fill="#1C1033" />
      <circle cx="327" cy="99" r="4" fill="none" stroke="#1C1033" strokeWidth="1.5" />
      <circle cx="338" cy="99" r="4" fill="none" stroke="#1C1033" strokeWidth="1.5" />
      <path d="M331 99h3" stroke="#1C1033" strokeWidth="1.5" />
      <path d="M324 120l8 20 8-20" fill="none" stroke="#FFB81C" strokeWidth="2.4" strokeLinejoin="round" />
      <rect x="326.5" y="139" width="11" height="14" rx="2" fill="#FFFFFF" stroke="#5A2FC2" strokeWidth="1.4" />
      <rect x="329" y="142" width="6" height="2" rx="1" fill="#5A2FC2" />
      <rect x="296" y="156" width="32" height="7" rx="1.5" fill="#FFB81C" />
      <rect x="298" y="150" width="30" height="7" rx="1.5" fill="#FFFFFF" />
      <rect x="297" y="162" width="31" height="6" rx="1.5" fill="#D8CBFA" />
      <circle cx="326" cy="160" r="4.5" fill="#E8B48F" />
    </g>

    {/* Filing cabinet */}
    <g>
      <rect x="374" y="144" width="38" height="90" rx="4" fill="#4A23A8" />
      <rect x="374" y="144" width="38" height="90" rx="4" fill="none" stroke="#2A1260" strokeWidth="1.5" />
      <rect x="379" y="150" width="28" height="24" rx="2" fill="#5A2FC2" />
      <rect x="379" y="178" width="28" height="24" rx="2" fill="#5A2FC2" />
      <rect x="379" y="206" width="28" height="24" rx="2" fill="#5A2FC2" />
      <rect x="388" y="160" width="10" height="3" rx="1.5" fill="#FFB81C" />
      <rect x="388" y="188" width="10" height="3" rx="1.5" fill="#FFB81C" />
      <rect x="388" y="216" width="10" height="3" rx="1.5" fill="#FFB81C" />
    </g>
  </svg>
);
