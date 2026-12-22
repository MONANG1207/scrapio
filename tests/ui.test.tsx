/// <reference types="jest" />
import { render, screen } from '@testing-library/react-native';
import React from 'react';

import { Button, Input, StatusBadge } from '@/components/ui';

describe('Core mobile UI primitives', () => {
  test('renders accessible button and input with validation error', async () => {
    await render(
      <>
        <Button label="Submit Offer" />
        <Input label="Work Email" error="Valid email required" />
        <StatusBadge label="under_review" />
      </>
    );

    expect(screen.getByText('Submit Offer')).toBeTruthy();
    expect(screen.getByText('Work Email')).toBeTruthy();
    expect(screen.getByText('Valid email required')).toBeTruthy();
    expect(screen.getByText('UNDER REVIEW')).toBeTruthy();
  });
});
