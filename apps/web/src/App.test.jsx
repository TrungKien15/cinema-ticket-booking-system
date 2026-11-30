import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App';

describe('App component', () => {
  it('renders Cinema Booking header', () => {
    render(<App />);
    expect(screen.getByText(/Cinema Booking/i)).toBeInTheDocument();
  });

  it('renders services status section', () => {
    render(<App />);
    expect(screen.getByText(/Trạng thái các Microservices/i)).toBeInTheDocument();
  });
});
