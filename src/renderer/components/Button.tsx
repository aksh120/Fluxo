import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'deck-a' | 'deck-b' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'secondary',
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth = false,
  className = '',
  disabled,
  style,
  ...props
}) => {
  const getVariantStyles = (): React.CSSProperties => {
    switch (variant) {
      case 'primary':
        return {
          backgroundColor: '#F4F4F6',
          color: '#09090B',
          border: '1px solid rgba(255, 255, 255, 0.25)',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.5), var(--shadow-sm)',
          fontWeight: 500
        };
      case 'deck-a':
        return {
          backgroundColor: 'var(--deck-a-bg)',
          color: 'var(--deck-a-primary)',
          border: '1px solid var(--deck-a-border)',
          boxShadow: 'var(--highlight-top)',
          fontWeight: 500
        };
      case 'deck-b':
        return {
          backgroundColor: 'var(--deck-b-bg)',
          color: 'var(--deck-b-primary)',
          border: '1px solid var(--deck-b-border)',
          boxShadow: 'var(--highlight-top)',
          fontWeight: 500
        };
      case 'danger':
        return {
          backgroundColor: 'rgba(239, 68, 68, 0.12)',
          color: 'var(--accent-rose)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          fontWeight: 500
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          color: 'var(--text-secondary)',
          border: '1px solid transparent'
        };
      case 'secondary':
      default:
        return {
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--highlight-top), var(--shadow-sm)'
        };
    }
  };

  const getSizeStyles = (): React.CSSProperties => {
    switch (size) {
      case 'sm':
        return {
          padding: '5px 10px',
          fontSize: '12px',
          borderRadius: 'var(--radius-sm)',
          gap: '6px'
        };
      case 'lg':
        return {
          padding: '10px 20px',
          fontSize: '14px',
          borderRadius: 'var(--radius-sm)',
          gap: '8px'
        };
      case 'md':
      default:
        return {
          padding: '7px 14px',
          fontSize: '13px',
          borderRadius: 'var(--radius-sm)',
          gap: '7px'
        };
    }
  };

  const cleanOverrideStyle = style
    ? Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined))
    : undefined;

  return (
    <button
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'var(--font-body)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1,
        transition: 'background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast), transform var(--transition-fast)',
        width: fullWidth ? '100%' : 'auto',
        outline: 'none',
        ...getVariantStyles(),
        ...getSizeStyles(),
        ...cleanOverrideStyle
      }}
      className={`fluxo-button ${className}`}
      {...props}
    >
      {leftIcon && <span style={{ display: 'flex', alignItems: 'center' }}>{leftIcon}</span>}
      {children && <span>{children}</span>}
      {rightIcon && <span style={{ display: 'flex', alignItems: 'center' }}>{rightIcon}</span>}
    </button>
  );
};
