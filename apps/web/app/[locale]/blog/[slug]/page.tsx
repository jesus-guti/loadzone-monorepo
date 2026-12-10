import type { Metadata } from "next";
import { notFound } from "next/navigation";

type BlogPostProperties = {
  readonly params: Promise<{ slug: string }>;
};

export const generateMetadata = async (): Promise<Metadata> => ({});

export const generateStaticParams = async (): Promise<{ slug: string }[]> => [];

const BlogPost = async ({ params }: BlogPostProperties) => {
  await params;
  notFound();
};

export default BlogPost;
