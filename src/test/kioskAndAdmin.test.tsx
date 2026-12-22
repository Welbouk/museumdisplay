import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { KioskApp } from '../kiosk/KioskApp';
import { AdminApp } from '../admin/AdminApp';

describe('Touchscreen Kiosk Player', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders published exhibits, toggles pins, opens detail drawer, and resets', async () => {
    render(<KioskApp />);

    await waitFor(() => {
      expect(screen.getByText('The Butterwalk (1635–1640)')).toBeInTheDocument();
    });

    // Toggle Show All Pins
    const pinsToggle = screen.getByRole('button', { name: /Show All Pins/i });
    fireEvent.click(pinsToggle);
    expect(screen.getByText('Granite Colonnade')).toBeInTheDocument();

    // Activate hotspot to open slide-over detail drawer
    const graniteHotspot = screen.getByRole('button', { name: /Granite Colonnade/i });
    fireEvent.click(graniteHotspot);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Eleven Carved Dartmoor Granite Pillars')).toBeInTheDocument();

    // Instant Reset closes drawer and hides pins
    fireEvent.click(screen.getByRole('button', { name: /Reset display to start/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens hidden Maintenance overlay after 5 rapid corner taps', async () => {
    render(<KioskApp />);
    await waitFor(() => {
      expect(screen.getByText('The Butterwalk (1635–1640)')).toBeInTheDocument();
    });

    const statusPill = screen.getByRole('button', { name: /Kiosk sync status/i });
    for (let i = 0; i < 5; i++) {
      fireEvent.click(statusPill);
    }

    expect(screen.getByRole('dialog', { name: /Kiosk Maintenance/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Force Sync Now/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Cached Media Files/i)).toBeInTheDocument();
    });
  });
});

describe('Staff CMS & Role Enforcement UI', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('enforces contributor read-only restrictions on published exhibits and grants admin role management', async () => {
    render(<AdminApp />);

    // Enter Local Demo Mode as Contributor
    fireEvent.click(screen.getByRole('button', { name: /Enter Local Demo as Contributor/i }));

    await waitFor(() => {
      expect(screen.getByText(/Read-only for Contributor/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Staff Roles/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete$/i })).not.toBeInTheDocument();

    // Switch to Admin in demo banner
    fireEvent.click(screen.getByRole('button', { name: /Test as admin/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Staff Roles/i })).toBeInTheDocument();
    });

    // Switch to Visual Hotspot Editor tab
    fireEvent.click(screen.getByRole('tab', { name: /Visual Hotspot Editor/i }));
    expect(screen.getByRole('button', { name: /Place Pin/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Draw Box/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Draw Polygon/i })).toBeInTheDocument();
  });
});
