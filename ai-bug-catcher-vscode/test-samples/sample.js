// Test Sample: JavaScript
// Use this file to test code selection detection with AI Bug Catcher

function calculateDiscount(price, discountPercent) {
  // Potential bug: missing input validation and type coercion
  if (discountPercent > 100) {
    throw new Error("Discount cannot exceed 100%");
  }
  
  const discountAmount = price * (discountPercent / 100);
  return price - discountAmount;
}

function fetchUserData(userId) {
  // Potential bug: unhandled promise rejection
  return fetch(`https://api.example.com/users/${userId}`)
    .then(response => response.json());
}

// Select any of the functions above and run:
// 'AI Bug Catcher: Analyse Selected Code'
