# Firestore
| Koleksi | Field utama |
|---|---|
| users | role, client_id, status, email |
| clients | organization, name_lower, email, status, contact_name, phone, address, plan, quota_mb, disabled_modules |
| websites | client_id, name, path, domain |
| website_settings/{websiteId} | tampilan, kontak, menu header dan footer |
| articles, pages | website_id, client_id, title, slug, content, status, publish_at, category_id, tag_ids, featured_image, author |
| categories, tags | website_id, title, slug, parent_id |
| media | website_id, client_id, name, type, size, object, folder |
| comments | website_id, article_id, name, body, status, reply |
| themes | name, warna, huruf, layout, active, client_ids |
| activity_logs | action, client_id, title, created_by, created_at |
| paths, domains, slugs | penjaga keunikan |

Index: firestore.indexes.json.
