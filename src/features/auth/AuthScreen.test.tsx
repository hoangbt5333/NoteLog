import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthScreen } from './AuthScreen';

describe('AuthScreen', () => {
  it('renders password login by default and switches to Magic Link', () => {
    render(<AuthScreen theme="light" onToggleTheme={vi.fn()} />);

    expect(screen.getByText('NoteLog')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Magic Link/i }));
    expect(screen.queryByLabelText('Mật khẩu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gửi liên kết đăng nhập' })).toBeInTheDocument();
  });

  it('toggles between sign-in and sign-up in password mode', () => {
    render(<AuthScreen theme="dark" onToggleTheme={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký ngay' }));
    expect(screen.getByRole('button', { name: 'Tạo tài khoản' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument();
  });
});
