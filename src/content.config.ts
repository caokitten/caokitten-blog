import { defineCollection } from 'astro:content'
// The Markdown folders are immutable seed input. SSR reads the live database.
export const collections = {
  posts: defineCollection({ loader: async () => [] }),
  about: defineCollection({ loader: async () => [] }),
}
