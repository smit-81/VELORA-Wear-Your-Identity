import React, { useState } from 'react';
import { ChevronDown, Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext.tsx';
import { CurrencySelector } from './CurrencySelector.tsx';

const MEN_CATEGORIES = ['T-Shirts', 'Shirts', 'Jeans', 'Trousers', 'Jackets', 'Hoodies', 'Sneakers'];
const WOMEN_CATEGORIES = ['Dresses', 'Tops', 'Jeans', 'Trousers', 'Jackets', 'Skirts', 'Handbags'];
const COLLECTION_LINKS = [
  { label: 'Best Sellers', to: '/best-sellers' },
  { label: 'Trending Now', to: '/trending' },
  { label: 'Seasonal Sale', to: '/sale' },
  { label: 'All Pieces', to: '/shop' },
  { label: 'Client Reviews', to: '/reviews' },
];

export const Navbar: React.FC = () => {
  const { cart, wishlist, user, setIsCartDrawerOpen, setIsSearchOpen } = useStore();
  const [activeDropdown, setActiveDropdown] = useState<'men' | 'women' | 'collections' | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const isActive = (path: string) => location.pathname === path;

  return (
    <header
      className="sticky top-0 z-40 border-b border-black/10 bg-white/95 backdrop-blur-sm"
      onMouseLeave={() => setActiveDropdown(null)}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-6 px-4 sm:px-8">
        {/* Mobile menu trigger + Brand Zone */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="flex h-10 w-9 items-center justify-center text-[#111111] lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link
            to="/"
            className="font-editorial text-xl sm:text-2xl font-semibold tracking-[0.16em] sm:tracking-[0.22em] text-[#111111] whitespace-nowrap shrink-0"
          >
            VÉLORA
          </Link>
        </div>

        {/* Center Navigation Links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#444444]"
        >
          <Link
            to="/"
            className={`whitespace-nowrap shrink-0 py-5 transition-colors hover:text-[#111111] ${
              isActive('/') ? 'text-[#111111] underline underline-offset-8' : ''
            }`}
          >
            Home
          </Link>

          {/* Men Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setActiveDropdown('men')}
          >
            <Link
              to="/men"
              onClick={() => setActiveDropdown(null)}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-5 transition-colors hover:text-[#111111] ${
                isActive('/men') ? 'text-[#111111] underline underline-offset-8' : ''
              }`}
            >
              Men
              <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </Link>
            {activeDropdown === 'men' && (
              <div className="absolute left-0 top-full w-56 border border-black/10 bg-white p-4 shadow-lg">
                <Link
                  to="/men"
                  onClick={() => setActiveDropdown(null)}
                  className="mb-2 block border-b border-black/10 pb-2 text-xs font-semibold tracking-wider uppercase text-[#111111]"
                >
                  All Menswear
                </Link>
                <ul className="space-y-1.5">
                  {MEN_CATEGORIES.map((cat) => (
                    <li key={cat}>
                      <Link
                        to={`/men?category=${encodeURIComponent(cat)}`}
                        onClick={() => setActiveDropdown(null)}
                        className="block py-1 text-sm text-[#444444] hover:text-[#111111] hover:translate-x-0.5 transition-transform"
                      >
                        {cat}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Women Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setActiveDropdown('women')}
          >
            <Link
              to="/women"
              onClick={() => setActiveDropdown(null)}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-5 transition-colors hover:text-[#111111] ${
                isActive('/women') ? 'text-[#111111] underline underline-offset-8' : ''
              }`}
            >
              Women
              <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </Link>
            {activeDropdown === 'women' && (
              <div className="absolute left-0 top-full w-56 border border-black/10 bg-white p-4 shadow-lg">
                <Link
                  to="/women"
                  onClick={() => setActiveDropdown(null)}
                  className="mb-2 block border-b border-black/10 pb-2 text-xs font-semibold tracking-wider uppercase text-[#111111]"
                >
                  All Womenswear
                </Link>
                <ul className="space-y-1.5">
                  {WOMEN_CATEGORIES.map((cat) => (
                    <li key={cat}>
                      <Link
                        to={`/women?category=${encodeURIComponent(cat)}`}
                        onClick={() => setActiveDropdown(null)}
                        className="block py-1 text-sm text-[#444444] hover:text-[#111111] hover:translate-x-0.5 transition-transform"
                      >
                        {cat}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <Link
            to="/new-arrivals"
            className={`whitespace-nowrap shrink-0 py-5 transition-colors hover:text-[#111111] ${
              isActive('/new-arrivals') ? 'text-[#111111] underline underline-offset-8' : ''
            }`}
          >
            New Arrivals
          </Link>

          {/* Collections Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setActiveDropdown('collections')}
          >
            <button
              type="button"
              onClick={() =>
                setActiveDropdown((prev) => (prev === 'collections' ? null : 'collections'))
              }
              aria-expanded={activeDropdown === 'collections'}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-5 transition-colors hover:text-[#111111]"
            >
              Collections
              <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </button>
            {activeDropdown === 'collections' && (
              <div className="absolute left-0 top-full w-56 border border-black/10 bg-white p-4 shadow-lg">
                <ul className="space-y-1.5">
                  {COLLECTION_LINKS.map((item) => (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        onClick={() => setActiveDropdown(null)}
                        className="block py-1.5 text-sm text-[#444444] hover:text-[#111111] hover:translate-x-0.5 transition-transform"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </nav>

        {/* Right Action Icons */}
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          <div className="hidden lg:block mr-1">
            <CurrencySelector variant="navbar" />
          </div>

          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            aria-label="Search VÉLORA catalog"
            className="flex h-10 w-9 sm:w-10 items-center justify-center text-[#111111] hover:bg-[#F5F5F5] transition-colors"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>

          <Link
            to={user ? '/account' : '/signin'}
            aria-label={user ? `Account (${user.fullName})` : 'Sign in to account'}
            className="flex h-10 w-9 sm:w-10 items-center justify-center text-[#111111] hover:bg-[#F5F5F5] transition-colors"
          >
            <User className="h-[18px] w-[18px]" />
          </Link>

          <Link
            to="/wishlist"
            aria-label={`Wishlist (${wishlist.length} saved)`}
            className="relative flex h-10 w-9 sm:w-10 items-center justify-center text-[#111111] hover:bg-[#F5F5F5] transition-colors"
          >
            <Heart className="h-[18px] w-[18px]" />
            {wishlist.length > 0 && (
              <span className="absolute top-1.5 right-1 flex h-4 min-w-[16px] items-center justify-center bg-[#111111] px-1 text-[10px] font-medium text-white tabular-nums">
                {wishlist.length}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(true)}
            aria-label={`Shopping bag (${totalBagCount} items)`}
            className="relative flex h-10 items-center gap-1 px-2 text-[#111111] hover:bg-[#F5F5F5] transition-colors whitespace-nowrap"
          >
            <ShoppingBag className="h-[18px] w-[18px]" />
            <span className="text-xs font-semibold tabular-nums">{totalBagCount}</span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-black/10 bg-white px-5 py-6 lg:hidden">
          <nav className="flex flex-col space-y-4 text-base font-medium text-[#111111]">
            <Link to="/" onClick={() => setMobileMenuOpen(false)}>
              Home
            </Link>
            <Link to="/men" onClick={() => setMobileMenuOpen(false)}>
              Men Collection
            </Link>
            <Link to="/women" onClick={() => setMobileMenuOpen(false)}>
              Women Collection
            </Link>
            <Link to="/new-arrivals" onClick={() => setMobileMenuOpen(false)}>
              New Arrivals
            </Link>
            <Link to="/best-sellers" onClick={() => setMobileMenuOpen(false)}>
              Best Sellers
            </Link>
            <Link to="/trending" onClick={() => setMobileMenuOpen(false)}>
              Trending Now
            </Link>
            <Link to="/sale" onClick={() => setMobileMenuOpen(false)}>
              Sale Collection
            </Link>
            <Link to="/shop" onClick={() => setMobileMenuOpen(false)}>
              All Products
            </Link>
            <div className="border-t border-black/10 pt-4 flex flex-col space-y-3 text-sm text-[#444444]">
              <CurrencySelector variant="mobile" />
              <Link to={user ? '/account' : '/signin'} onClick={() => setMobileMenuOpen(false)}>
                {user ? `My Account (${user.fullName})` : 'Sign In / Create Account'}
              </Link>
              <Link to="/track-order" onClick={() => setMobileMenuOpen(false)}>
                Track Order
              </Link>
              <Link to="/admin" onClick={() => setMobileMenuOpen(false)}>
                Admin Console
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
