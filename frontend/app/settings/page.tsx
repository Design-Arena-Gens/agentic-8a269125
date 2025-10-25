'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store';
import Sidebar from '@/components/Sidebar';
import { subscriptionAPI } from '@/lib/api';
import { Settings, User, Store, CreditCard, Bell } from 'lucide-react';

export default function SettingsPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [subscription, setSubscription] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.push('/login');
      return;
    }

    fetchSubscription();
  }, [user, router]);

  const fetchSubscription = async () => {
    try {
      const response = await subscriptionAPI.getStatus();
      setSubscription(response.data);
    } catch (error) {
      console.error('Error fetching subscription:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex">
      <Sidebar />
      <div className="ml-64 flex-1 p-8 bg-gray-50 min-h-screen">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Settings size={36} />
            Settings
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-lg shadow">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <User size={24} />
                  Profile Information
                </h2>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                  <input
                    type="text"
                    value={user?.name || ''}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    readOnly
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    readOnly
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                  <input
                    type="text"
                    value={user?.role || ''}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent capitalize"
                    readOnly
                  />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <Store size={24} />
                  Store Settings
                </h2>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Store Name</label>
                  <input
                    type="text"
                    placeholder="My Store"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Receipt Footer</label>
                  <textarea
                    placeholder="Thank you for your business!"
                    rows={3}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <button className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors">
                  Save Changes
                </button>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <Bell size={24} />
                  Notifications
                </h2>
              </div>
              <div className="p-6 space-y-4">
                <label className="flex items-center gap-3">
                  <input type="checkbox" className="w-4 h-4 text-blue-600" defaultChecked />
                  <span className="text-gray-700">Low stock alerts</span>
                </label>
                <label className="flex items-center gap-3">
                  <input type="checkbox" className="w-4 h-4 text-blue-600" defaultChecked />
                  <span className="text-gray-700">New order notifications</span>
                </label>
                <label className="flex items-center gap-3">
                  <input type="checkbox" className="w-4 h-4 text-blue-600" />
                  <span className="text-gray-700">Daily sales summary</span>
                </label>
                <label className="flex items-center gap-3">
                  <input type="checkbox" className="w-4 h-4 text-blue-600" />
                  <span className="text-gray-700">AI insights notifications</span>
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <CreditCard size={24} />
                  Subscription
                </h2>
              </div>
              <div className="p-6">
                <div className="text-center mb-6">
                  <p className="text-sm text-gray-600 mb-2">Current Plan</p>
                  <p className="text-2xl font-bold text-gray-900 capitalize">
                    {subscription?.subscription_plan || 'Free'}
                  </p>
                  <span className={`inline-block px-3 py-1 text-xs rounded-full mt-2 ${
                    subscription?.subscription_status === 'active'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {subscription?.subscription_status || 'Active'}
                  </span>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="p-4 border border-gray-200 rounded-lg">
                    <h3 className="font-semibold text-gray-900 mb-1">Basic</h3>
                    <p className="text-2xl font-bold text-gray-900 mb-2">₹999<span className="text-sm text-gray-600">/month</span></p>
                    <ul className="text-sm text-gray-600 space-y-1">
                      <li>• 1 Store</li>
                      <li>• Unlimited Products</li>
                      <li>• Basic Analytics</li>
                    </ul>
                  </div>

                  <div className="p-4 border-2 border-blue-500 rounded-lg bg-blue-50">
                    <h3 className="font-semibold text-gray-900 mb-1">Pro</h3>
                    <p className="text-2xl font-bold text-gray-900 mb-2">₹2999<span className="text-sm text-gray-600">/month</span></p>
                    <ul className="text-sm text-gray-600 space-y-1">
                      <li>• 5 Stores</li>
                      <li>• AI Insights</li>
                      <li>• Advanced Analytics</li>
                      <li>• WhatsApp Integration</li>
                    </ul>
                  </div>

                  <div className="p-4 border border-gray-200 rounded-lg">
                    <h3 className="font-semibold text-gray-900 mb-1">Enterprise</h3>
                    <p className="text-2xl font-bold text-gray-900 mb-2">₹9999<span className="text-sm text-gray-600">/month</span></p>
                    <ul className="text-sm text-gray-600 space-y-1">
                      <li>• Unlimited Stores</li>
                      <li>• All Features</li>
                      <li>• Priority Support</li>
                      <li>• Custom Integrations</li>
                    </ul>
                  </div>
                </div>

                <button className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition-colors">
                  Upgrade Plan
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
