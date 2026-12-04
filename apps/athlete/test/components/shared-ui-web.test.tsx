import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  LocaleSelect,
} from '@ovranto/ui-web';
import { cn as sharedCn } from '@ovranto/ui-web/utils';
import { cn } from '@shared/lib/utils';

afterEach(cleanup);

describe('shared UI primitives as real DOM components', () => {
  test('shadcn utility alias reuses the shared class merger', () => {
    expect(cn).toBe(sharedCn);
    expect(cn('px-2', false, 'px-4', { 'font-bold': true })).toBe('px-4 font-bold');
  });

  test('Button is an accessible native button and handles disabled state', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Створити</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Створити' }));
    expect(onClick).toHaveBeenCalledOnce();

    rerender(
      <Button onClick={onClick} disabled>
        Створити
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Створити' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Створити' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  test('Button asChild forwards accessible anchor semantics and styling', () => {
    render(
      <Button asChild variant="outline">
        <a href="https://example.test/workouts">Мої тренування</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Мої тренування' });
    expect(link.getAttribute('href')).toBe('https://example.test/workouts');
    expect(link.getAttribute('data-slot')).toBe('button');
  });

  test('Input retains standard input accessibility and type', () => {
    const { container } = render(
      <>
        <label htmlFor="shared-email">Email</label>
        <Input
          id="shared-email"
          type="email"
          aria-invalid="true"
          required
          placeholder="email@example.test"
        />
      </>,
    );
    const input = container.querySelector('input');
    expect(screen.getByRole('textbox', { name: 'Email' })).toBe(input);
    expect(input?.getAttribute('type')).toBe('email');
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(input?.hasAttribute('required')).toBe(true);
    expect(input?.getAttribute('data-slot')).toBe('input');
  });

  test('LocaleSelect preserves native accessibility, controlled value and change events', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <LocaleSelect aria-label="Language" value="uk" onChange={onChange} />,
    );
    const select = screen.getByRole('combobox', { name: 'Language' });
    expect((select as HTMLSelectElement).value).toBe('uk');
    expect(screen.getByRole('option', { name: 'Українська' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'English' })).toBeTruthy();
    fireEvent.change(select, { target: { value: 'en' } });
    expect(onChange).toHaveBeenCalledOnce();

    rerender(<LocaleSelect aria-label="Language" value="en" onChange={onChange} disabled />);
    expect((select as HTMLSelectElement).value).toBe('en');
    expect(select.hasAttribute('disabled')).toBe(true);
  });

  test('Card slots preserve content order and semantic headings', () => {
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>Прогрес</CardTitle>
          <CardDescription>За тиждень</CardDescription>
        </CardHeader>
        <CardContent>
          <p>3 тренування</p>
        </CardContent>
      </Card>,
    );
    expect(screen.getByRole('heading', { name: 'Прогрес' }).tagName).toBe('H3');
    expect(screen.getByText('3 тренування')).toBeTruthy();
    expect(container.querySelectorAll('[data-slot]')).toHaveLength(5);
  });
});
