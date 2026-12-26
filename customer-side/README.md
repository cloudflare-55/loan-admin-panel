# Customer website ke liye (loan form wali site)

Admin panel tab hi applications dikhayega jab customer website inhi tables mein data save kare.
Neeche wale code snippets apni loan website mein lagayein (wohi Supabase project).

## 1. Signup ke waqt naam/phone bhejein
```js
await supabase.auth.signUp({
  email, password,
  options: { data: { full_name: name, phone } },   // profile khud ban jata hai
})
```

## 2. Form shuru hote hi Draft banayein (admin ko "Draft" mein dikhega)
```js
const { data: { user } } = await supabase.auth.getUser()

// pehle se koi draft/rejected application hai?
let { data: app } = await supabase.from('loan_applications')
  .select('*').eq('user_id', user.id).in('status', ['draft', 'rejected'])
  .order('created_at', { ascending: false }).limit(1).maybeSingle()

if (!app) {
  const r = await supabase.from('loan_applications')
    .insert({ user_id: user.id, status: 'draft' }).select().single()
  app = r.data
}
```

## 3. Har step par form save karein
```js
await supabase.from('loan_applications').update({
  full_name, father_name, cnic, dob, gender, phone, email, address, city,
  employment_type, employer, monthly_income,
  loan_amount, tenure_months, purpose,
  bank_name, account_title, account_number,
  extra: { /* koi bhi extra field, e.g. reference_name: '...' */ },
}).eq('id', app.id)
```

## 4. Documents upload
Path hamesha `<user_id>/<application_id>/<file>` hona chahiye.
```js
async function uploadDoc(file, docType) {   // docType: cnic_front, cnic_back, selfie, salary_slip, bank_statement, utility_bill, other
  const path = `${user.id}/${app.id}/${docType}-${Date.now()}-${file.name}`
  const { error } = await supabase.storage.from('loan-documents').upload(path, file)
  if (error) throw error
  await supabase.from('application_documents').insert({
    application_id: app.id, user_id: user.id, doc_type: docType, file_path: path, file_name: file.name,
  })
}
```

## 5. Submit (admin ko "Pending" mein dikhega)
```js
await supabase.from('loan_applications').update({ status: 'pending' }).eq('id', app.id)
```

## 6. Reject hone par wapis form par
Agar `app.status === 'rejected'` ho to customer ko `app.rejection_reason` dikhayein aur wohi form (step 3/4)
dobara khol dein. Customer theek kar ke step 5 dobara chalaye — application phir se **Pending** mein aa jayegi.
Pending / approved application customer edit nahi kar sakta (database khud rokta hai).

## 7. Notifications
`NotificationBell.jsx` ko apni website ke header mein lagayein:
```jsx
import NotificationBell from './NotificationBell.jsx'
<NotificationBell supabase={supabase} />
```
Approve, reject, disburse, complete, loan modify, ya admin ka "Send notification" — sab is bell mein aate hain.

## 8. Password reset link (admin panel se banaya gaya)
Link customer website ke jis page par khulega wahan ye lagayein:
```js
supabase.auth.onAuthStateChange(async (event) => {
  if (event === 'PASSWORD_RECOVERY') {
    const newPassword = prompt('Naya password likhein')
    if (newPassword) await supabase.auth.updateUser({ password: newPassword })
  }
})
```
Supabase → Authentication → URL Configuration → Redirect URLs mein us page ka address add karein.
