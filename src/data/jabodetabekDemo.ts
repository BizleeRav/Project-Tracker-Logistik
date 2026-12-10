import type { CustomerStop, Warehouse } from '../types/logistics';

export const JABODETABEK_CENTER: [number, number] = [-6.238, 106.965];
export const JABODETABEK_DEFAULT_ZOOM = 11;

export const DEFAULT_WAREHOUSE: Warehouse = {
  id: 'wh-main',
  name: 'Warehouse Utama',
  address: 'Ketuk Edit atau Pilih di Peta untuk mengatur lokasi',
  lat: -6.2088,
  lng: 106.8456,
  departureTime: '08:00',
};

export const DEMO_WAREHOUSE: Warehouse = {
  id: 'wh-cikarang',
  name: 'Warehouse Cikarang Hub',
  address: 'Kawasan Industri Jababeka, Cikarang, Kab. Bekasi',
  lat: -6.2986,
  lng: 107.1456,
  departureTime: '08:00',
};

export const DEMO_CUSTOMERS: CustomerStop[] = [
  {
    id: 'cust-1',
    name: 'Distributor Jaya Bekasi',
    address: 'Jl. Ahmad Yani, Bekasi Barat, Kota Bekasi',
    lat: -6.2447,
    lng: 106.9936,
    serviceTimeMin: 15,
    loadKg: 450,
    enabled: true,
    notes: 'Loading dock pintu timur',
  },
  {
    id: 'cust-2',
    name: 'Gudang Ritel Cakung',
    address: 'Jl. Raya Bekasi KM 22, Cakung, Jakarta Timur',
    lat: -6.1856,
    lng: 106.9428,
    serviceTimeMin: 20,
    loadKg: 600,
    enabled: true,
    notes: 'Konfirmasi satpam sebelum masuk',
  },
  {
    id: 'cust-3',
    name: 'Sentra Niaga Sunter',
    address: 'Jl. Danau Sunter Utara, Tanjung Priok, Jakarta Utara',
    lat: -6.1436,
    lng: 106.8781,
    serviceTimeMin: 15,
    loadKg: 500,
    enabled: true,
  },
  {
    id: 'cust-4',
    name: 'Toko Makmur Kemang Pratama',
    address: 'Jl. Kemang Pratama Raya, Rawalumbu, Bekasi',
    lat: -6.2869,
    lng: 106.9892,
    serviceTimeMin: 10,
    loadKg: 300,
    enabled: true,
  },
  {
    id: 'cust-5',
    name: 'Mitra Logistik Cibitung',
    address: 'Jl. Teuku Umar, Cibitung, Kab. Bekasi',
    lat: -6.2654,
    lng: 107.0938,
    serviceTimeMin: 15,
    loadKg: 350,
    enabled: true,
  },
];

