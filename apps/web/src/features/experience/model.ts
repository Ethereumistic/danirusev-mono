import type {
  Configurator,
  PublicBlockedDates,
  PublicCardV2,
  PublicDetailV2,
  PublicImage,
} from '@/lib/echoray/types'
import {
  type IconName,
  type PatternKey,
  presentationFor,
  type ThemeColor,
} from './presentation'

/** Everything the experience page renders; built on the server from an Echoray product. */
export type ExperienceDetail = {
  source: 'live' | 'fixture'
  slug: string
  title: string
  subtitle: string
  /** First description paragraph: the quote and the meta description. */
  intro: string
  theme: ThemeColor
  pattern: PatternKey | null
  icon: IconName
  /** Gallery photos: `src` at detail size, `srcSet` adding the card size, `thumb` for the strip. */
  images: { src: string; srcSet: string; thumb: string; alt: string }[]
  stats: { duration: string; car: string; power: string; tires: string }
  /** City shown in the program's location card, e.g. "Сапарева баня". */
  locationLabel: string | null
  programLabel: string | null
  program: {
    time: string
    activity: string
    description: string
    icon?: IconName
  }[]
  included: string[]
  notIncluded: string[]
  /** Base price in minor units (the sale price while a sale runs); null when the price is on request. */
  basePrice: number | null
  /** The regular base price while a sale lowers it, else null. */
  regularPrice: number | null
  /** When the sale ends (ms), when it has an end. */
  saleEndsAt: number | null
  currency: string
  inquiry: string | null
  configurator: Configurator | null
  /** Days the business calendar has taken (Echoray `commerce-calendar`), or null. */
  blockedDates: PublicBlockedDates | null
}

export type ResolveImage = (
  image: PublicImage,
  preset: 'thumbnail' | 'card' | 'detail',
) => string

type Section = { heading: string; items: string[] }

/** "Intro\n\nПрограма:\n• a\n• b" → intro + bulleted sections (the Echoray product-file convention). */
function splitDescription(description: string) {
  const blocks = description.split(/\n{2,}/)
  const intro: string[] = []
  const sections: Section[] = []
  for (const block of blocks) {
    const lines = block.split('\n')
    const heading = lines[0]?.match(/^(.+):\s*$/)?.[1]
    const items = lines
      .slice(1)
      .filter((line) => /^\s*[•\-*]\s?/.test(line))
      .map((line) => line.replace(/^\s*[•\-*]\s?/, ''))
    if (heading && items.length) sections.push({ heading, items })
    else intro.push(block.trim())
  }
  return { intro: intro.join('\n\n'), sections }
}

const list = (value: string | undefined) =>
  value
    ? value
        .split(/,\s+/)
        .map((item) => item.trim())
        .filter(Boolean)
    : []

export function toExperienceDetail(
  product: PublicDetailV2,
  source: 'live' | 'fixture',
  resolveImage: ResolveImage,
): ExperienceDetail {
  const presentation = presentationFor(product.slug)
  const spec = (label: string) =>
    product.specifications.find(
      (s) => s.label.trim().toLowerCase() === label.toLowerCase(),
    )?.value
  const { intro, sections } = splitDescription(product.description)
  const programSection = sections[0]
  const steps = presentation.program
  const program = programSection
    ? programSection.items.map((description, index) => {
        // The timeline labels only apply while Echoray keeps the same number of steps.
        const step =
          steps.length === programSection.items.length
            ? steps[index]
            : undefined
        return {
          time: step?.time ?? String(index + 1),
          activity: step?.activity ?? '',
          description,
          ...(step?.icon ? { icon: step.icon } : {}),
        }
      })
    : []
  const inquiry = product.experience?.inquiry?.label ?? null
  return {
    source,
    slug: product.slug,
    title: product.name,
    subtitle: product.page?.headline ?? '',
    intro,
    theme: presentation.theme,
    pattern: presentation.pattern,
    icon: presentation.icon,
    images: product.gallery.map((image, index) => {
      const src = resolveImage(image, 'detail')
      const card = resolveImage(image, 'card')
      return {
        src,
        srcSet: card === src ? '' : `${card} 640w, ${src} 1200w`,
        thumb: resolveImage(image, 'thumbnail'),
        alt: image.alt || `${product.name} ${index + 1}`,
      }
    }),
    stats: {
      duration: spec('Време') ?? '60 мин',
      car: spec('Автомобил') ?? 'BMW E46',
      power: spec('Мощност') ?? '400 HP',
      tires: spec('Гуми') ?? '4',
    },
    locationLabel: list(spec('Локация'))[0] ?? null,
    programLabel: programSection?.heading ?? null,
    program,
    included: list(spec('Цената включва')),
    notIncluded: list(spec('Цената не включва')),
    ...priceOf(product, inquiry),
    currency: product.currency,
    inquiry,
    configurator: product.experience?.configurator ?? null,
    blockedDates: product.experience?.blockedDates ?? null,
  }
}

/** What it costs now and, while a sale lowers the "from" price, the regular one (minor units). */
function priceOf(card: PublicCardV2, inquiry: string | null) {
  if (inquiry || card.minAmount <= 0)
    return { basePrice: null, regularPrice: null, saleEndsAt: null }
  const sale =
    card.sale && card.sale.minAmount < card.minAmount ? card.sale : null
  return {
    basePrice: sale?.minAmount ?? card.minAmount,
    regularPrice: sale ? card.minAmount : null,
    saleEndsAt: sale?.endsAt ?? null,
  }
}

export type ExperienceCardPrice = {
  slug: string
  price: number | null
  /** The regular price while a sale lowers `price`. */
  regularPrice: number | null
  inquiry: string | null
  /** The product's first gallery image (the catalog thumbnail), at card and detail size. */
  image: { src: string; srcSet: string; alt: string } | null
}

export function toCardPrice(
  card: PublicCardV2,
  resolveImage: (image: PublicImage, preset: 'card' | 'detail') => string,
): ExperienceCardPrice {
  const inquiry = card.experience?.inquiry?.label ?? null
  const prices = priceOf(card, inquiry)
  const first = card.images[0]
  const src = first && resolveImage(first, 'card')
  const large = first && resolveImage(first, 'detail')
  return {
    slug: card.slug,
    price: prices.basePrice,
    regularPrice: prices.regularPrice,
    inquiry,
    image:
      first && src && large
        ? {
            src,
            srcSet: src === large ? '' : `${src} 640w, ${large} 1200w`,
            alt: first.alt || card.name,
          }
        : null,
  }
}
