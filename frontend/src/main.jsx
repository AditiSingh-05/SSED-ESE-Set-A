import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const apiUrl = import.meta.env.VITE_API_URL || '';
const heroArt = '/images/bookshop.webp';
const artwork = new Map([
  ['The Kubernetes Book', '/images/orchestration.webp'],
  ['Designing Data-Intensive Applications', '/images/data-systems.webp'],
]);
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function App() {
  const [books, setBooks] = useState([]);
  const [catalogue, setCatalogue] = useState('loading');
  const [pendingId, setPendingId] = useState(null);
  const [notice, setNotice] = useState(null);

  async function loadBooks() {
    setCatalogue('loading');
    try {
      const response = await fetch(`${apiUrl}/api/books`);
      if (!response.ok) throw new Error('Catalogue unavailable');
      setBooks(await response.json());
      setCatalogue('ready');
    } catch {
      setCatalogue('error');
    }
  }

  useEffect(() => { loadBooks(); }, []);

  async function placeOrder(book) {
    setPendingId(book.id);
    setNotice(null);
    try {
      const response = await fetch(`${apiUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookIds: [book.id] }),
      });
      if (!response.ok) throw new Error('Order unavailable');
      const { message, orderId } = await response.json();
      setNotice({ title: message, detail: 'Order ID: ' + orderId, bookId: book.id });
    } catch {
      setNotice({ title: 'Could not place the demo order.', detail: 'Please try again.', bookId: book.id, error: true });
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="store">
      <header className="masthead">
        <a className="wordmark" href="#"><span className="wordmark-icon" aria-hidden="true"><i /><i /></span>Campus Bookstore</a>
        <a className="nav-link" href="#catalogue">Catalogue</a>
      </header>

      <main>
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">Campus Bookstore</h1>
            <p>Browse the campus collection and try placing a demo order.</p>
            <a className="hero-link" href="#catalogue">Browse books <span aria-hidden="true">↓</span></a>
          </div>
          <img className="hero-art" src={heroArt} alt="" width="1200" height="800" fetchPriority="high" />
        </section>

        <section className="catalogue" id="catalogue" aria-labelledby="catalogue-title">
          <div className="catalogue-heading">
            <h2 id="catalogue-title">The catalogue</h2>
            {catalogue === 'ready' && <span className="count">{books.length} {books.length === 1 ? 'title' : 'titles'}</span>}
          </div>

          {catalogue === 'loading' && <p className="message" role="status">Loading catalogue…</p>}
          {catalogue === 'error' && (
            <div className="message"><p role="alert">Could not load the catalogue.</p>
              <button className="action" type="button" onClick={loadBooks}>Try again</button>
            </div>
          )}
          {catalogue === 'ready' && books.length === 0 && <p className="message">No books are available yet.</p>}

          {books.length > 0 && (
            <ul className="book-grid">
              {books.map(book => (
                <li className="book-card" key={book.id}>
                  <img className="book-art" src={artwork.get(book.title) ?? heroArt} alt="" width="900" height="600" loading="lazy" />
                  <div className="book-copy">
                    <h3>{book.title}</h3>
                    <p className="book-author">by {book.author}</p>
                    <div className="book-actions">
                      <strong className="price">{currency.format(Number(book.price))}</strong>
                      <button className="action" type="button" onClick={() => placeOrder(book)} disabled={pendingId !== null}>
                        {pendingId === book.id ? 'Placing order…' : 'Place demo order'}
                      </button>
                    </div>
                    <div role="status">
                      {notice?.bookId === book.id && (
                        <div className={notice.error ? 'notice notice-error' : 'notice'}>
                          <strong>{notice.title}</strong>
                          <span>{notice.detail}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <footer className="footer"><span>Campus Bookstore</span><span>Demo orders only</span></footer>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
