import { NewYearGreeting } from "@/components/seasonal/NewYearDecor";
import Link from "next/link";
import styles from "./ErrorState.module.css";

type ErrorStateProps = {
    kind?: "page" | "product" | "unavailable";
    onRetry?: () => void;
};

const content = {
    page: {
        code: "404",
        title: "Page not found",
        description: "Sorry, the page you're looking for doesn't exist or may have been moved.",
    },
    product: {
        code: "404",
        title: "Product not found",
        description: "The product you're looking for doesn't exist or may have been removed.",
    },
    unavailable: {
        code: "!",
        title: "Something went wrong",
        description: "We couldn't load this product right now. Please try again.",
    },
} as const;

export default function ErrorState({ kind = "page", onRetry }: ErrorStateProps) {
    const { code, title, description } = content[kind];

    return (
        <main className={styles.page} aria-labelledby="error-state-title">
            <header className={styles.brand}>IndieKonnect</header>
            <section className={styles.content}>
                <NewYearGreeting />
                <div className={styles.illustration} aria-hidden="true">
                    <span className={styles.code}>{code}</span>
                </div>
                <h1 id="error-state-title" className={styles.title}>{title}</h1>
                <p className={styles.description}>{description}</p>
                <div className={styles.actions}>
                    {/* A full document navigation also works on Apache-served static 404 pages. */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a href="/" className={styles.primary}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                            <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />
                        </svg>
                        Go to Homepage
                        <span aria-hidden="true">→</span>
                    </a>
                    {kind === "product" && (
                        <Link href="/products" className={styles.secondary}>Browse Products</Link>
                    )}
                    {onRetry && (
                        <button type="button" className={styles.secondary} onClick={onRetry}>Try Again</button>
                    )}
                </div>
            </section>
            <footer className={styles.footer}>One Nation, One Network, Endless Possibilities</footer>
        </main>
    );
}
