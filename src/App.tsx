import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { SearchOverlay } from './components/SearchOverlay.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { FirebaseProvider } from './context/FirebaseContext.tsx';
import { StoreProvider } from './context/StoreContext.tsx';
import {
  AccountAddressesPage,
  AccountDashboardPage,
  AccountOrdersPage,
  AccountProfilePage,
} from './pages/AccountPages.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  SignInPage,
  SignUpPage,
} from './pages/AuthPages.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { CollectionPage } from './pages/CollectionPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  NotFoundPage,
  PrivacyPolicyPage,
  ReturnsPage,
  TermsPage,
} from './pages/InfoPages.tsx';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage.tsx';
import { OrderTrackingPage } from './pages/OrderTrackingPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { ReviewsPage } from './pages/ReviewsPage.tsx';
import { WishlistPage } from './pages/WishlistPage.tsx';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <FirebaseProvider>
          <StoreProvider>
            <div className="flex min-h-screen flex-col bg-white text-[#111111]">
              <Navbar />
              <main className="flex-1">
            <Routes>
              {/* Main Pages */}
              <Route path="/" element={<HomePage />} />
              <Route
                path="/men"
                element={
                  <CollectionPage
                    title="Men Collection"
                    subtitle="Tailored wool overcoats, Japanese selvedge denim, and heavyweight 320GSM essentials."
                    presetGender="men"
                  />
                }
              />
              <Route
                path="/women"
                element={
                  <CollectionPage
                    title="Women Collection"
                    subtitle="Draped mulberry silk dresses, cashmere tailoring, and matte calfskin leather goods."
                    presetGender="women"
                  />
                }
              />
              <Route
                path="/new-arrivals"
                element={
                  <CollectionPage
                    title="New Arrivals"
                    subtitle="Latest Autumn/Winter atelier pieces freshly released from our studio."
                    presetCollection="new-arrivals"
                  />
                }
              />
              <Route
                path="/best-sellers"
                element={
                  <CollectionPage
                    title="Best Sellers"
                    subtitle="Our most enduring wardrobe foundations, chosen daily by VÉLORA clients."
                    presetCollection="best-sellers"
                  />
                }
              />
              <Route
                path="/trending"
                element={
                  <CollectionPage
                    title="Trending Collection"
                    subtitle="Current season silhouettes leading editorial demand across Mumbai and New Delhi."
                    presetCollection="trending"
                  />
                }
              />
              <Route
                path="/sale"
                element={
                  <CollectionPage
                    title="Seasonal Sale"
                    subtitle="Curated archive silhouettes offered at private seasonal pricing."
                    presetCollection="sale"
                  />
                }
              />
              <Route
                path="/shop"
                element={
                  <CollectionPage
                    title="All Collections"
                    subtitle="Browse the complete VÉLORA catalog across menswear, womenswear, footwear, and bags."
                  />
                }
              />
              <Route
                path="/search"
                element={
                  <CollectionPage
                    title="Search Results"
                    subtitle="Filter across garments, materials, colors, sizes, and price ranges."
                    isSearchPage
                  />
                }
              />
              <Route path="/product/:slug" element={<ProductDetailPage />} />

              {/* Shopping Pages */}
              <Route path="/cart" element={<CartPage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/order-confirmation/:orderId" element={<OrderConfirmationPage />} />
              <Route path="/track-order" element={<OrderTrackingPage />} />
              <Route path="/reviews" element={<ReviewsPage />} />

              {/* Authentication Pages */}
              <Route path="/signin" element={<SignInPage />} />
              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* User Account Pages */}
              <Route path="/account" element={<AccountDashboardPage />} />
              <Route path="/account/orders" element={<AccountOrdersPage />} />
              <Route path="/account/profile" element={<AccountProfilePage />} />
              <Route path="/account/addresses" element={<AccountAddressesPage />} />

              {/* Brand, Concierge & Legal Pages */}
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/faq" element={<FaqPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/returns" element={<ReturnsPage />} />

              {/* Protected Admin Dashboard */}
              <Route path="/admin" element={<AdminDashboardPage />} />

              {/* Custom 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
          <CartDrawer />
          <SearchOverlay />
              <ToastContainer />
            </div>
          </StoreProvider>
        </FirebaseProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
