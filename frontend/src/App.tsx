import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { LoginGate } from './auth/LoginGate';
import { Layout } from './components/Layout';
import { BookPage } from './pages/BookPage';
import { Home } from './pages/Home';
import { Library } from './pages/Library';
import { Player } from './pages/Player';
import { Profile } from './pages/Profile';
import { Reader } from './pages/Reader';
import { Search } from './pages/Search';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
});

// HashRouter: the Mini App works on any static hosting without server configuration.
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LoginGate>
          <HashRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<Home />} />
                <Route path="/search" element={<Search />} />
                <Route path="/library" element={<Library />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/book/:id" element={<BookPage />} />
                <Route path="/book/:id/read" element={<Reader />} />
                <Route path="/book/:id/listen" element={<Player />} />
              </Route>
            </Routes>
          </HashRouter>
        </LoginGate>
      </AuthProvider>
    </QueryClientProvider>
  );
}
