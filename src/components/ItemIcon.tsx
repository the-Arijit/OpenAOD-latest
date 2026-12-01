import React from 'react';
import { ItemId } from '../game/types';

interface ItemIconProps {
  itemId: ItemId;
  className?: string;
}

export const ItemIcon: React.FC<ItemIconProps> = ({ itemId, className = 'w-6 h-6' }) => {
  switch (itemId) {
    case 'storage_key':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <rect x="2.5" y="13.5" width="4.2" height="5.2" rx="0.8" fill="#a82c24" stroke="#d95c4e" strokeWidth="1.1" transform="rotate(-18 4.6 16)" />
          <circle cx="8.5" cy="11.5" r="2.8" stroke="#b84a3c" strokeWidth="1.9" />
          <path d="M11.3 11.5h7.2M16.5 11.5v2.8" stroke="#b84a3c" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'study_key':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <circle cx="7" cy="12" r="3.6" stroke="#edc254" strokeWidth="1.9" />
          <polygon points="7,9.6 9.4,12 7,14.4 4.6,12" fill="#2cc96b" />
          <path d="M10.6 12h9.4M12.2 9.5v5M16.6 12v3.2M19.4 12v2.4" stroke="#edc254" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'master_key':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <circle cx="5.5" cy="9.5" r="2.1" stroke="#e4ecf4" strokeWidth="1.7" />
          <circle cx="5.5" cy="14.5" r="2.1" stroke="#e4ecf4" strokeWidth="1.7" />
          <circle cx="8" cy="12" r="2.4" stroke="#e4ecf4" strokeWidth="1.8" />
          <rect x="10" y="10.2" width="2.2" height="3.6" rx="0.6" fill="#d92b33" />
          <path d="M12.2 12h9.5M17.2 8.8v6.4M20.4 9.5v5" stroke="#e4ecf4" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'hammer':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="#c9bca6" strokeWidth="1.7" className={className}>
          <path d="M14 6l4 4-2 2-4-4 2-2z" />
          <path d="M13 7l-1.5-1.5c-.8-.8-2.2-.8-3 0L7 7l3 3" strokeLinecap="round" />
          <path d="M12.5 10.5L5 18" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'pliers':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="#b3594c" strokeWidth="1.7" className={className}>
          <path d="M8 20l3.5-8L9 5l3 2 3-2-2.5 7L16 20" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="11.5" r="1.3" fill="#c9bca6" stroke="none" />
        </svg>
      );
    case 'copper_wire':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="#c97d4b" strokeWidth="1.7" className={className}>
          <ellipse cx="12" cy="10" rx="6" ry="3" />
          <ellipse cx="12" cy="14" rx="6" ry="3" />
          <path d="M6 10v4M18 10v4" />
        </svg>
      );
    case 'blown_fuse':
    case 'repaired_fuse': {
      const active = itemId === 'repaired_fuse';
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={active ? '#8ab587' : '#8a867c'} strokeWidth="1.7" className={className}>
          <rect x="7" y="5" width="10" height="14" rx="1.5" />
          <path d="M7 9h10M7 15h10" />
          {active ? (
            <path d="M10 12h4" stroke="#d4b26a" strokeWidth="2" />
          ) : (
            <path d="M10 11l4 2" stroke="#8f251e" strokeDasharray="1.5 1.5" />
          )}
        </svg>
      );
    }
    case 'carved_crest':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="#c59d52" strokeWidth="1.7" className={className}>
          <rect x="6" y="4" width="12" height="16" rx="1" />
          <polygon points="12,8 15,12 12,16 9,12" />
        </svg>
      );
    case 'access_card':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="#d4cdc0" strokeWidth="1.7" className={className}>
          <rect x="4" y="6.5" width="16" height="11" rx="1.5" />
          <path d="M4 10.5h16" stroke="#c59d52" strokeWidth="2" />
          <path d="M7 14.5h4" />
        </svg>
      );
    case 'battery':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="#7da180" strokeWidth="1.7" className={className}>
          <rect x="7" y="6" width="10" height="14" rx="1.5" />
          <path d="M10 4h4v2h-4z" />
          <path d="M12 10v5M9.5 12.5h5" strokeLinecap="round" />
        </svg>
      );
    case 'gun_key':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <circle cx="7" cy="12" r="3.4" stroke="#9aa4ae" strokeWidth="1.9" />
          <circle cx="7" cy="12" r="1.1" fill="#c59d52" />
          <path d="M10.4 12h9.2M15.8 12v3.2M18.6 12v4" stroke="#9aa4ae" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'pistol':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <path d="M3 8.5h16.5l1.5 2v2H12.5l-1.5 2H8.5l-1.5 5H3.8l1.7-7.2L3 11.5V8.5z" fill="#3b424a" stroke="#b9c2cc" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M5.5 14l-1.5 5.3h2.8l1.4-4.8" fill="#5e3622" />
          <path d="M10 12.5a1.8 1.8 0 0 0 3.2 0" stroke="#b9c2cc" strokeWidth="1.2" />
        </svg>
      );
    case 'pistol_ammo':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <rect x="4" y="8" width="16" height="11" rx="1.2" fill="#2c241d" stroke="#c59d52" strokeWidth="1.5" />
          <path d="M8.5 16v-4.5c0-.9.8-1.8.8-1.8s.8.9.8 1.8V16M12 16v-4.5c0-.9.8-1.8.8-1.8s.8.9.8 1.8V16M15.5 16v-4.5c0-.9.8-1.8.8-1.8s.8.9.8 1.8V16" stroke="#e0b861" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="#d2c7b2" strokeWidth="1.6" className={className}>
          <path d="M6 4h9l3 3v13H6V4z" />
          <path d="M9 10h6M9 13.5h6M9 17h4" strokeLinecap="round" />
        </svg>
      );
  }
};
