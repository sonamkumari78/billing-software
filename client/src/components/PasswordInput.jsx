import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

// A password box with an eye button to show / hide the password
export default function PasswordInput({ value, onChange, placeholder, minLength, required }) {
  const [show, setShow] = useState(false);

  return (
    <div className="password-field">
      <input
        type={show ? 'text' : 'password'}   // text = visible, password = dots
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        minLength={minLength}
        required={required}
      />
      <button
        type="button"                        // "button" so it does NOT submit the form
        className="eye-btn"
        onClick={() => setShow(!show)}
        title={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}