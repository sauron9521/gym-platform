import { pageMetadata } from '@/shared/lib/seo';
import { IntroPage } from '@/widgets/content/ui/intro-page';

export const metadata = pageMetadata({
  title: 'Про проєкт',
  description:
    'OVRANTO — проєкт єдиної цифрової екосистеми, що поєднує спортсменів, тренерів і зручні інструменти для тренувань.',
  path: '/about',
});

export default function Page() {
  return (
    <IntroPage
      eyebrow="Про OVRANTO"
      title="Платформа, яку ми розвиваємо"
      description="OVRANTO — проєкт єдиної цифрової екосистеми, що поєднує спортсменів, тренерів і зручні інструменти для тренувань."
    />
  );
}
