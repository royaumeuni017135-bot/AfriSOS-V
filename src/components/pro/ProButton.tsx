import React from 'react';
import { Trash2 } from 'lucide-react';
import { useProLanguage } from '../../context/ProLanguageContext';

type ProButtonVariant = 'primary' | 'secondary' | 'danger' | 'dangerOutline' | 'ghost';

interface ProButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ProButtonVariant;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const ProButton: React.FC<ProButtonProps> = ({
  variant = 'primary',
  isLoading = false,
  leftIcon,
  rightIcon,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles = "min-h-[44px] px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:scale-100";
  
  const variants: Record<ProButtonVariant, string> = {
    primary: "bg-[#D4AF37] text-[#171513] hover:bg-[#E5C048]",
    secondary: "bg-white dark:bg-[#121620] border-2 border-[#D4AF37] text-[#171513] dark:text-white hover:bg-gray-50 dark:hover:bg-[#1A1F2E]",
    danger: "bg-[#C62828] dark:bg-[#D32F2F] text-white border border-[#8E0000] hover:bg-[#B71C1C] dark:hover:bg-[#E53935]",
    dangerOutline: "bg-white dark:bg-transparent border border-[#C62828] text-[#B71C1C] dark:text-[#FF8A80] hover:bg-red-50 dark:hover:bg-red-950/20",
    ghost: "bg-transparent text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5",
  };

  const disabledStyles = disabled 
    ? "bg-[#D9D5CC] dark:bg-[#2A2F3A] text-[#57524D] dark:text-[#A1A1AA] border-transparent" 
    : variants[variant];

  return (
    <button
      className={`${baseStyles} ${disabledStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
      ) : (
        <>
          {leftIcon}
          {children}
          {rightIcon}
        </>
      )}
    </button>
  );
};

export const ProTrashButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', ...props }) => {
  const { t } = useProLanguage();
  return (
    <button
      className={`w-11 h-11 min-h-[44px] rounded-2xl bg-[#C62828] dark:bg-[#D32F2F] text-white flex items-center justify-center hover:bg-[#B71C1C] dark:hover:bg-[#E53935] active:scale-95 transition-all cursor-pointer ${className}`}
      aria-label={t('Supprimer', 'Delete')}
      {...props}
    >
      <Trash2 className="w-5 h-5" />
    </button>
  );
};
