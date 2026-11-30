import { test, expect } from 'vitest';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Controller, FormProvider, useForm, useFormContext } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

test('renders TanStack Query hooks with the Expo React singleton', async () => {
  const client = new QueryClient();
  function Probe() {
    return (
      <Text>{useQueryClient() === client ? 'same query context' : 'wrong query context'}</Text>
    );
  }
  const view = await render(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  expect(view.getByText('same query context')).toBeTruthy();
});

test('renders React Hook Form and its resolver with the Expo React singleton', async () => {
  const schema = z.object({ name: z.string().min(1) });
  type Values = z.infer<typeof schema>;
  function Field() {
    const { control } = useFormContext<Values>();
    return (
      <Controller
        control={control}
        name="name"
        render={({ field }) => <Text>{field.value}</Text>}
      />
    );
  }
  function Probe() {
    const form = useForm<Values>({
      resolver: zodResolver(schema),
      defaultValues: { name: 'same form context' },
    });
    return (
      <FormProvider {...form}>
        <Field />
      </FormProvider>
    );
  }
  const view = await render(<Probe />);
  expect(view.getByText('same form context')).toBeTruthy();
});
